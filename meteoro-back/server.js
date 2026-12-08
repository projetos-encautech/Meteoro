require('dotenv').config();
const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const axios = require('axios');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

// ============================================================================
// 1. CONSTANTES E CONFIGURAÇÕES DO AMBIENTE
// ============================================================================

const PORT = process.env.PORT || 8081;
const FUSO_BRASILIA = 'America/Sao_Paulo';
const DEPARTAMENTO_PADRAO = 'Geral';
const TEMPO_MINIMO_PONTO_MINUTOS_PADRAO = 30;
const SEDE_LAT_PADRAO = -21.533;
const SEDE_LNG_PADRAO = -42.635;
const RAIO_PERMITIDO_METROS_PADRAO = 150;
const ATRASO_EMAIL_ENCERRAMENTO_MINUTOS = 5;
const RETENTION_LOGS_DIAS = 1;
const LOTE_LIMPEZA_LOGS = 1000;

const EXPEDIENTE_PADRAO = {
    diasSemana: [1, 2, 3, 4, 5],
    horaInicio: '07:00',
    horaFim: '19:00',
};

const NOMES_DIAS_SEMANA = {
    0: 'Domingo',
    1: 'Segunda-feira',
    2: 'Terça-feira',
    3: 'Quarta-feira',
    4: 'Quinta-feira',
    5: 'Sexta-feira',
    6: 'Sábado',
};

const MAPA_DIA_SEMANA_EN_PARA_NUM = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
};

const ALLOWED_ORIGINS = [
    'https://meteoro-3qa.pages.dev',
    'http://localhost:3000',
    'http://localhost:5173',
];

const BREVO_API_KEY = process.env.BREVO_API_KEY;
const BREVO_SENDER_EMAIL = process.env.BREVO_SENDER_EMAIL || 'Diretoria.Projetos@encautech.com';
const BREVO_SENDER_NAME = process.env.BREVO_SENDER_NAME || 'Meteoro - Encautech';
const GP_REPORT_EMAIL = process.env.GP_REPORT_EMAIL || 'gp@encautech.com';

// ============================================================================
// 2. INICIALIZAÇÃO DO APP, BANCO (TIDB) E RATE LIMITERS
// ============================================================================

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    next();
});

app.use(
    cors({
        origin: (origin, callback) => {
            if (!origin || ALLOWED_ORIGINS.includes(origin)) {
                return callback(null, true);
            }
            return callback(new Error('Origem não autorizada pelo CORS.'));
        },
    })
);

app.use(express.json({ limit: '50kb' }));

const db = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 4000,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'meteoro',
    timezone: 'Z',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    ssl: {
        minVersion: 'TLSv1.2',
        rejectUnauthorized: true,
    },
});

function chavePorIpEIdentificador(req, extra = '') {
    const ip = ipKeyGenerator(req);
    const identificador = extra ? String(extra).trim().toLowerCase() : '';
    return identificador ? `${ip}:${identificador}` : ip;
}

const emailLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    keyGenerator: (req) => chavePorIpEIdentificador(req, normalizarEmail(req.body?.email)),
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Muitas solicitações de código para este e-mail. Aguarde 15 minutos e tente novamente.' },
});

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    skipSuccessfulRequests: true,
    keyGenerator: (req) =>
        chavePorIpEIdentificador(
            req,
            normalizarEmail(req.body?.email) || parseIdPositivo(req.body?.Id) || ''
        ),
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Muitas tentativas de acesso em sequência. Aguarde 15 minutos antes de tentar novamente.' },
});

const pontoLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 30,
    keyGenerator: (req) =>
        chavePorIpEIdentificador(
            req,
            parseIdPositivo(req.body?.Id) || normalizarEmail(req.body?.email) || ''
        ),
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Muitas requisições de ponto em sequência. Aguarde alguns instantes e tente novamente.' },
});

const adminLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 120,
    keyGenerator: (req) =>
        chavePorIpEIdentificador(
            req,
            parseIdPositivo(req.body?.adminUsuarioId ?? req.body?.usuarioId) ||
                normalizarEmail(req.body?.adminEmail) ||
                ''
        ),
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Muitas ações administrativas em sequência. Aguarde alguns instantes e tente novamente.' },
});

const logsLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: 180,
    keyGenerator: (req) =>
        chavePorIpEIdentificador(req, parseIdPositivo(req.body?.usuarioId) || ''),
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Limite de envio de logs atingido temporariamente.' },
});

const estadoJobs = {
    limpezaLogs1Dia: { ultimaExecucao: null, ok: null, detalhe: 'pendente' },
    limpezaExpirados: { ultimaExecucao: null, ok: null, detalhe: 'pendente' },
    metasSemanais: { ultimaExecucao: null, ok: null, detalhe: 'pendente' },
    avisosPendenciaEncerramento: { ultimaExecucao: null, ok: null, detalhe: 'pendente' },
    relatorioEncerramentoGP: { ultimaExecucao: null, ok: null, detalhe: 'pendente' },
    resetDomingo: { ultimaExecucao: null, ok: null, detalhe: 'pendente' },
};

function atualizarEstadoJob(nomeJob, ok, detalhe = '') {
    estadoJobs[nomeJob] = {
        ultimaExecucao: new Date().toISOString(),
        ok,
        detalhe,
    };
}

db.on('error', (err) => {
    console.error('Erro no pool do banco de dados:', err.code || err.message, err);
});

db.query('SELECT 1', (err) => {
    if (err) {
        console.error('Erro ao conectar ao banco de dados:', err);
        return;
    }
    console.log('Conectado ao banco de dados TiDB com sucesso!');
});

process.on('uncaughtException', (err) => {
    const transientCodes = ['PROTOCOL_CONNECTION_LOST', 'ECONNRESET', 'ETIMEDOUT'];
    if (err && transientCodes.includes(err.code)) {
        console.warn('Queda transitória de conexão capturada e tratada:', err.code);
        return;
    }
    console.error('Exceção não tratada:', err);
});

process.on('unhandledRejection', (reason) => {
    console.error('Promise rejeitada sem tratamento:', reason);
});

// ============================================================================
// 3. FUNÇÕES UTILITÁRIAS E DE ACESSO A DADOS
// ============================================================================

function executarEmTransacao(workFn) {
    return new Promise((resolve, reject) => {
        db.getConnection((connErr, conn) => {
            if (connErr) return reject(connErr);

            conn.beginTransaction((txErr) => {
                if (txErr) {
                    conn.release();
                    return reject(txErr);
                }

                const queryTx = (sql, params = []) =>
                    new Promise((resQuery, rejQuery) => {
                        conn.query(sql, params, (qErr, rows) => {
                            if (qErr) return rejQuery(qErr);
                            return resQuery(rows);
                        });
                    });

                workFn(queryTx)
                    .then((resultado) => {
                        conn.commit((commitErr) => {
                            if (commitErr) {
                                return conn.rollback(() => {
                                    conn.release();
                                    reject(commitErr);
                                });
                            }
                            conn.release();
                            return resolve(resultado);
                        });
                    })
                    .catch((err) => {
                        conn.rollback(() => {
                            conn.release();
                            reject(err);
                        });
                    });
            });
        });
    });
}

function parseIdPositivo(valor) {
    if (valor === null || valor === undefined || valor === '') return null;
    const num = Number(valor);
    if (!Number.isInteger(num) || num <= 0) return null;
    return num;
}

function normalizarEmail(email) {
    return String(email || '').trim().toLowerCase();
}

function normalizarDepartamento(body = {}) {
    const bruto = body?.Departamento ?? body?.departamento ?? '';
    const texto = String(bruto || '').trim();
    return texto || DEPARTAMENTO_PADRAO;
}

function normalizarMinutosMinimo(valor, fallback = TEMPO_MINIMO_PONTO_MINUTOS_PADRAO) {
    const num = Number(valor);
    if (!Number.isInteger(num) || num < 0 || num > 240) {
        return fallback;
    }
    return num;
}

function normalizarHoraHHMM(valor) {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(valor || '').trim());
    if (!match) return null;
    return `${match[1]}:${match[2]}`;
}

function horaHHMMParaMinutos(horaStr) {
    const normalizada = normalizarHoraHHMM(horaStr);
    if (!normalizada) return null;
    const [h, m] = normalizada.split(':').map(Number);
    return h * 60 + m;
}

function normalizarDiasSemana(dias) {
    if (!Array.isArray(dias)) return null;
    return Array.from(
        new Set(
            dias
                .map((d) => Number(d))
                .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        )
    ).sort((a, b) => a - b);
}

function formatarResumoExpediente(expediente) {
    const dias = normalizarDiasSemana(expediente?.diasSemana) || EXPEDIENTE_PADRAO.diasSemana;
    const inicio = normalizarHoraHHMM(expediente?.horaInicio) || EXPEDIENTE_PADRAO.horaInicio;
    const fim = normalizarHoraHHMM(expediente?.horaFim) || EXPEDIENTE_PADRAO.horaFim;

    const nomes = dias.map((d) => NOMES_DIAS_SEMANA[d] || d);
    const ehSegSex =
        dias.length === 5 &&
        dias[0] === 1 &&
        dias[1] === 2 &&
        dias[2] === 3 &&
        dias[3] === 4 &&
        dias[4] === 5;
    const ehTodos = dias.length === 7;

    const textoDias = ehTodos
        ? 'todos os dias'
        : ehSegSex
            ? 'segunda a sexta'
            : nomes.length > 0
                ? nomes.join(', ')
                : 'nenhum dia configurado';

    return `${textoDias}, das ${inicio} às ${fim}`;
}

function parsearExpedienteValor(valorBruto) {
    if (!valorBruto) return { ...EXPEDIENTE_PADRAO };
    try {
        const obj = typeof valorBruto === 'string' ? JSON.parse(valorBruto) : valorBruto;
        const dias = normalizarDiasSemana(obj?.diasSemana);
        const inicio = normalizarHoraHHMM(obj?.horaInicio);
        const fim = normalizarHoraHHMM(obj?.horaFim);
        if (!dias || dias.length === 0 || !inicio || !fim) {
            return { ...EXPEDIENTE_PADRAO };
        }
        return {
            diasSemana: dias,
            horaInicio: inicio,
            horaFim: fim,
        };
    } catch {
        return { ...EXPEDIENTE_PADRAO };
    }
}

function obterConfigExpediente(callback) {
    const sql = "SELECT valor FROM ConfiguracoesSistema WHERE chave = 'expediente_funcionamento' LIMIT 1";
    db.query(sql, (err, rows) => {
        if (err) {
            if (err.code !== 'ER_NO_SUCH_TABLE') {
                console.warn('Falha ao ler expediente_funcionamento, usando padrão:', err.code || err.message);
            }
            return callback(null, { ...EXPEDIENTE_PADRAO });
        }
        if (!rows || rows.length === 0) {
            return callback(null, { ...EXPEDIENTE_PADRAO });
        }
        return callback(null, parsearExpedienteValor(rows[0].valor));
    });
}

function normalizarCoordenada(valor, min, max) {
    if (valor === null || valor === undefined || valor === '') return null;
    const num = Number(valor);
    if (!Number.isFinite(num) || num < min || num > max) return null;
    return Number(num.toFixed(7));
}

function normalizarRaioMetros(valor, fallback = RAIO_PERMITIDO_METROS_PADRAO) {
    const num = Number(valor);
    if (!Number.isInteger(num) || num < 10 || num > 10000) return fallback;
    return num;
}

function calcularDistanciaMetros(lat1, lon1, lat2, lon2) {
    const R = 6371e3;
    const phi1 = (lat1 * Math.PI) / 180;
    const phi2 = (lat2 * Math.PI) / 180;
    const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
    const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

    const a =
        Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
        Math.cos(phi1) * Math.cos(phi2) *
        Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
}

function obterLocaisPermitidosAtivos(callback) {
    const sql = `
        SELECT Id, Nome, Latitude, Longitude, RaioMetros, Ativo
        FROM LocaisPermitidos
        WHERE Ativo = 1
        ORDER BY Id ASC
    `;
    db.query(sql, (err, rows) => {
        if (err) {
            if (err.code !== 'ER_NO_SUCH_TABLE') {
                console.warn('Falha ao ler LocaisPermitidos, usando sede padrão:', err.code || err.message);
            }
            return callback(null, [{
                Id: 0,
                Nome: 'Sede Principal',
                Latitude: SEDE_LAT_PADRAO,
                Longitude: SEDE_LNG_PADRAO,
                RaioMetros: RAIO_PERMITIDO_METROS_PADRAO,
                Ativo: 1,
            }]);
        }

        const locaisFormatados = (rows || []).map((r) => ({
            Id: r.Id,
            Nome: r.Nome,
            Latitude: Number(r.Latitude),
            Longitude: Number(r.Longitude),
            RaioMetros: normalizarRaioMetros(r.RaioMetros, RAIO_PERMITIDO_METROS_PADRAO),
            Ativo: Number(r.Ativo) === 1 ? 1 : 0,
        }));

        return callback(null, locaisFormatados);
    });
}

function avaliarLocalizacaoContraLocais(latitude, longitude, locais = []) {
    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
        return { permitido: false, motivo: 'COORDENADAS_INVALIDAS' };
    }

    if (!Array.isArray(locais) || locais.length === 0) {
        return { permitido: false, motivo: 'SEM_LOCAL_ATIVO', menorDistancia: null };
    }

    let menorDistancia = Infinity;
    let localMaisProximo = null;

    for (const local of locais) {
        const raio = normalizarRaioMetros(local.RaioMetros, RAIO_PERMITIDO_METROS_PADRAO);
        const dist = calcularDistanciaMetros(latNum, lngNum, Number(local.Latitude), Number(local.Longitude));
        if (dist < menorDistancia) {
            menorDistancia = dist;
            localMaisProximo = { ...local, RaioMetros: raio };
        }
        if (dist <= raio) {
            return {
                permitido: true,
                local: { ...local, RaioMetros: raio },
                distancia: Math.round(dist),
            };
        }
    }

    return {
        permitido: false,
        motivo: 'FORA_DO_RAIO',
        distancia: Number.isFinite(menorDistancia) ? Math.round(menorDistancia) : null,
        localMaisProximo,
    };
}

function obterTempoMinimoPontoSegundos(callback) {
    const sql = "SELECT valor FROM ConfiguracoesSistema WHERE chave = 'tempo_minimo_ponto_minutos' LIMIT 1";
    db.query(sql, (err, rows) => {
        if (err) {
            console.warn('Falha ao ler tempo_minimo_ponto_minutos, usando padrão 30m:', err.code || err.message);
            return callback(null, TEMPO_MINIMO_PONTO_MINUTOS_PADRAO * 60, TEMPO_MINIMO_PONTO_MINUTOS_PADRAO);
        }
        const minutos = rows && rows.length > 0
            ? normalizarMinutosMinimo(rows[0].valor, TEMPO_MINIMO_PONTO_MINUTOS_PADRAO)
            : TEMPO_MINIMO_PONTO_MINUTOS_PADRAO;
        return callback(null, minutos * 60, minutos);
    });
}

function validarFormatoHoraHHMMSS(valor) {
    const texto = String(valor || '').trim();
    const match = /^(\d{1,4}):([0-5]\d):([0-5]\d)$/.exec(texto);
    if (!match) return null;
    const h = String(Number(match[1])).padStart(2, '0');
    return `${h}:${match[2]}:${match[3]}`;
}

function horaHHMMSSParaSegundos(valor) {
    if (!valor) return 0;
    const partes = String(valor).trim().split(':').map(Number);
    if (partes.length !== 3 || partes.some((n) => Number.isNaN(n))) return 0;
    return partes[0] * 3600 + partes[1] * 60 + partes[2];
}

function formatarSegundosParaHHMMSS(totalSegundos) {
    const segs = Math.max(0, Math.floor(Number(totalSegundos) || 0));
    const h = Math.floor(segs / 3600);
    const m = Math.floor((segs % 3600) / 60);
    const s = segs % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function calcularDiferencaSegundos(inicio, fim, maxHoras = 12) {
    const tInicio = new Date(inicio).getTime();
    const tFim = new Date(fim).getTime();
    if (Number.isNaN(tInicio) || Number.isNaN(tFim)) return 0;
    const maxSegundos = maxHoras * 60 * 60;
    const diffSegundos = Math.floor((tFim - tInicio) / 1000);
    return Math.min(Math.max(diffSegundos, 0), maxSegundos);
}

function calcularDiferencaHHMMSS(inicio, fim, maxHoras = 12) {
    const diffSegundos = calcularDiferencaSegundos(inicio, fim, maxHoras);
    return formatarSegundosParaHHMMSS(diffSegundos);
}

function obterAgoraBrasilia() {
    const agoraUtc = new Date();
    const partes = new Intl.DateTimeFormat('en-US', {
        timeZone: FUSO_BRASILIA,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        weekday: 'short',
    }).formatToParts(agoraUtc);

    const map = {};
    partes.forEach((p) => {
        map[p.type] = p.value;
    });

    const hora = Number(map.hour === '24' ? 0 : map.hour);
    const minuto = Number(map.minute || 0);
    const diaSemana = map.weekday;
    const diaSemanaNum = MAPA_DIA_SEMANA_EN_PARA_NUM[diaSemana] ?? 0;
    return { hora, minuto, diaSemana, diaSemanaNum };
}

function estaDentroDoExpedienteConfigurado(config = EXPEDIENTE_PADRAO) {
    const { hora, minuto, diaSemanaNum } = obterAgoraBrasilia();
    const dias = normalizarDiasSemana(config?.diasSemana) || EXPEDIENTE_PADRAO.diasSemana;
    if (!dias.includes(diaSemanaNum)) return false;

    const minInicio = horaHHMMParaMinutos(config?.horaInicio) ?? (7 * 60);
    const minFim = horaHHMMParaMinutos(config?.horaFim) ?? (19 * 60);
    const minAtual = hora * 60 + minuto;

    if (minFim === minInicio) return false;
    if (minFim > minInicio) {
        return minAtual >= minInicio && minAtual < minFim;
    }
    return minAtual >= minInicio || minAtual < minFim;
}

function jaPassouDoHorarioFimHoje(config = EXPEDIENTE_PADRAO, offsetMinutos = 0) {
    const { hora, minuto, diaSemanaNum } = obterAgoraBrasilia();
    const dias = normalizarDiasSemana(config?.diasSemana) || EXPEDIENTE_PADRAO.diasSemana;
    if (!dias.includes(diaSemanaNum)) return false;

    const minFimBase = horaHHMMParaMinutos(config?.horaFim) ?? (19 * 60);
    const minAlvo = minFimBase + Number(offsetMinutos || 0);
    const minAtual = hora * 60 + minuto;

    if (minAlvo >= 1440) {
        return minAtual >= (minAlvo % 1440) && minAtual < minFimBase;
    }
    return minAtual >= minAlvo;
}

function obterUltimoDiaFuncionamentoSemana(config = EXPEDIENTE_PADRAO) {
    const dias = normalizarDiasSemana(config?.diasSemana) || EXPEDIENTE_PADRAO.diasSemana;
    if (dias.length === 0) return 5;
    if (dias.includes(0) && dias.length > 1) return 0;
    return dias[dias.length - 1];
}

function ehHorarioEnvioEncerramentoSemana(config = EXPEDIENTE_PADRAO) {
    const { hora, minuto, diaSemanaNum } = obterAgoraBrasilia();
    const ultimoDia = obterUltimoDiaFuncionamentoSemana(config);
    if (diaSemanaNum !== ultimoDia) return false;

    const minFimBase = horaHHMMParaMinutos(config?.horaFim) ?? (19 * 60);
    const minAlvo = minFimBase + ATRASO_EMAIL_ENCERRAMENTO_MINUTOS;
    const minAtual = hora * 60 + minuto;

    if (minAlvo >= 1440) {
        return minAtual >= (minAlvo % 1440) && minAtual < minFimBase;
    }
    return minAtual >= minAlvo;
}

function ehHorarioResetDomingo() {
    const { hora, minuto, diaSemana } = obterAgoraBrasilia();
    if (diaSemana !== 'Sun') return false;
    return hora === 23 && minuto >= 50;
}

function formatarEntradaBrasilia(dataEntrada) {
    try {
        return new Intl.DateTimeFormat('pt-BR', {
            timeZone: FUSO_BRASILIA,
            dateStyle: 'short',
            timeStyle: 'short',
        }).format(new Date(dataEntrada));
    } catch {
        return String(dataEntrada);
    }
}

function formatarDataBR(dataIso) {
    if (!dataIso) return '';
    const partes = String(dataIso).slice(0, 10).split('-');
    return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : String(dataIso);
}

// América/São Paulo é UTC-3 (00:00:00 -03:00 = 03:00:00 UTC)
function obterIntervaloSemanaBrasilia(dataReferencia = new Date()) {
    const partes = new Intl.DateTimeFormat('en-CA', {
        timeZone: FUSO_BRASILIA,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(dataReferencia);

    const map = {};
    partes.forEach((p) => {
        map[p.type] = p.value;
    });

    const dataBrasilia = new Date(`${map.year}-${map.month}-${map.day}T12:00:00Z`);
    const diaSemana = dataBrasilia.getUTCDay();
    const diffSegunda = diaSemana === 0 ? -6 : 1 - diaSemana;

    const segunda = new Date(dataBrasilia);
    segunda.setUTCDate(dataBrasilia.getUTCDate() + diffSegunda);

    const domingo = new Date(segunda);
    domingo.setUTCDate(segunda.getUTCDate() + 6);

    const semanaInicio = segunda.toISOString().slice(0, 10);
    const semanaFim = domingo.toISOString().slice(0, 10);
    const hojeStr = `${map.year}-${map.month}-${map.day}`;

    const inicioSemanaUtc = new Date(`${semanaInicio}T03:00:00.000Z`);
    const fimSemanaUtc = new Date(`${domingo.toISOString().slice(0, 10)}T03:00:00.000Z`);
    fimSemanaUtc.setUTCDate(fimSemanaUtc.getUTCDate() + 1);

    const inicioHojeUtc = new Date(`${hojeStr}T03:00:00.000Z`);
    const fimHojeUtc = new Date(inicioHojeUtc.getTime() + 24 * 60 * 60 * 1000);

    return {
        semanaInicio,
        semanaFim,
        hojeStr,
        inicioSemanaUtc,
        fimSemanaUtc,
        inicioHojeUtc,
        fimHojeUtc,
    };
}

function autenticarAdmin(reqBody, callback, opcoes = {}) {
    const {
        adminEmail,
        adminSenha,
        usuarioId,
        adminUsuarioId,
    } = reqBody || {};

    const idSessao = parseIdPositivo(adminUsuarioId ?? (opcoes.usuarioIdEhAlvo ? null : usuarioId));
    if (idSessao) {
        const sqlPorId = 'SELECT Id, Nome, Email, isAdmin FROM Usuario WHERE Id = ? LIMIT 1';
        return db.query(sqlPorId, [idSessao], (err, rows) => {
            if (err) return callback(err, null);
            if (!rows || rows.length === 0) return callback(null, null);

            const admin = rows[0];
            if (Number(admin.isAdmin) !== 1) return callback(null, null);
            return callback(null, admin);
        });
    }

    const emailLimpo = normalizarEmail(adminEmail);
    const senhaTexto = String(adminSenha || '');

    if (!emailLimpo || !senhaTexto) {
        return callback(null, null);
    }

    const sql = 'SELECT Id, Nome, Email, Senha, isAdmin FROM Usuario WHERE LOWER(TRIM(Email)) = ? LIMIT 1';
    db.query(sql, [emailLimpo], (err, rows) => {
        if (err) return callback(err, null);
        if (!rows || rows.length === 0) return callback(null, null);

        const admin = rows[0];
        if (Number(admin.isAdmin) !== 1) return callback(null, null);

        const senhaValida = bcrypt.compareSync(senhaTexto, String(admin.Senha || ''));
        if (!senhaValida) return callback(null, null);

        return callback(null, admin);
    });
}

function registrarAuditoriaAdmin(admin, acao, detalhes = '') {
    const emailAdmin = admin?.Email || 'desconhecido';
    const info = detalhes ? ` | ${detalhes}` : '';
    console.log(`[AUDITORIA ADMIN] admin=${emailAdmin} | acao=${acao}${info}`);
}

async function enviarEmailBrevo({ toEmail, toName, subject, htmlContent }) {
    if (!BREVO_API_KEY) {
        throw new Error('BREVO_API_KEY não configurada no ambiente.');
    }

    await axios.post(
        'https://api.brevo.com/v3/smtp/email',
        {
            sender: {
                name: BREVO_SENDER_NAME,
                email: BREVO_SENDER_EMAIL,
            },
            to: [
                {
                    email: toEmail,
                    name: toName || toEmail,
                },
            ],
            subject,
            htmlContent,
        },
        {
            headers: {
                'api-key': BREVO_API_KEY,
                'Content-Type': 'application/json',
            },
            timeout: 15000,
        }
    );
}

function buscarDadosSemanaisMembros(callback) {
    const {
        semanaInicio,
        semanaFim,
        hojeStr,
        inicioSemanaUtc,
        fimSemanaUtc,
    } = obterIntervaloSemanaBrasilia();

    const sqlComAjuste = `
        SELECT
            u.Id,
            u.Nome,
            u.Email,
            u.Cargo,
            u.Departamento,
            u.horas,
            COALESCE(u.ajuste_horas_semana_segundos, 0) AS ajuste_horas_semana_segundos,
            u.ultima_meta_notificada_semana,
            u.ultima_pendencia_notificada_semana,
            COALESCE((
                SELECT SUM(
                    LEAST(
                        GREATEST(TIMESTAMPDIFF(SECOND, h.Entrada, h.Saida), 0),
                        12 * 3600
                    )
                )
                FROM Horarios h
                WHERE h.IdUsuario = u.Id
                  AND h.Saida IS NOT NULL
                  AND h.Saida > h.Entrada
                  AND (u.ultimo_reset_horas_em IS NULL OR h.Entrada >= u.ultimo_reset_horas_em)
                  AND h.Entrada >= ?
                  AND h.Entrada < ?
            ), 0) AS segundos_fechados_semana,
            COALESCE((
                SELECT SUM(
                    LEAST(
                        GREATEST(TIMESTAMPDIFF(SECOND, h.Entrada, NOW()), 0),
                        12 * 3600
                    )
                )
                FROM Horarios h
                WHERE h.IdUsuario = u.Id
                  AND h.Saida IS NULL
                  AND (u.ultimo_reset_horas_em IS NULL OR h.Entrada >= u.ultimo_reset_horas_em)
                  AND h.Entrada >= ?
                  AND h.Entrada < ?
            ), 0) AS segundos_aberto_semana,
            COALESCE((
                SELECT sm.meta_horas
                FROM SemanasMeta sm
                WHERE sm.semana_inicio = ?
                LIMIT 1
            ), 4) AS meta_configurada,
            (
                SELECT sm.motivo
                FROM SemanasMeta sm
                WHERE sm.semana_inicio = ?
                LIMIT 1
            ) AS motivo_semana,
            EXISTS(
                SELECT 1
                FROM PeriodosFerias pf
                WHERE (pf.IdUsuario IS NULL OR pf.IdUsuario = u.Id)
                  AND ? BETWEEN pf.data_inicio AND pf.data_fim
            ) AS em_ferias,
            (
                SELECT pf.descricao
                FROM PeriodosFerias pf
                WHERE (pf.IdUsuario IS NULL OR pf.IdUsuario = u.Id)
                  AND ? BETWEEN pf.data_inicio AND pf.data_fim
                ORDER BY pf.IdUsuario DESC
                LIMIT 1
            ) AS descricao_ferias
        FROM Usuario u
    `;

    const sqlSemAjuste = `
        SELECT
            u.Id,
            u.Nome,
            u.Email,
            u.Cargo,
            u.Departamento,
            u.horas,
            0 AS ajuste_horas_semana_segundos,
            u.ultima_meta_notificada_semana,
            u.ultima_pendencia_notificada_semana,
            COALESCE((
                SELECT SUM(
                    LEAST(
                        GREATEST(TIMESTAMPDIFF(SECOND, h.Entrada, h.Saida), 0),
                        12 * 3600
                    )
                )
                FROM Horarios h
                WHERE h.IdUsuario = u.Id
                  AND h.Saida IS NOT NULL
                  AND h.Saida > h.Entrada
                  AND (u.ultimo_reset_horas_em IS NULL OR h.Entrada >= u.ultimo_reset_horas_em)
                  AND h.Entrada >= ?
                  AND h.Entrada < ?
            ), 0) AS segundos_fechados_semana,
            COALESCE((
                SELECT SUM(
                    LEAST(
                        GREATEST(TIMESTAMPDIFF(SECOND, h.Entrada, NOW()), 0),
                        12 * 3600
                    )
                )
                FROM Horarios h
                WHERE h.IdUsuario = u.Id
                  AND h.Saida IS NULL
                  AND (u.ultimo_reset_horas_em IS NULL OR h.Entrada >= u.ultimo_reset_horas_em)
                  AND h.Entrada >= ?
                  AND h.Entrada < ?
            ), 0) AS segundos_aberto_semana,
            COALESCE((
                SELECT sm.meta_horas
                FROM SemanasMeta sm
                WHERE sm.semana_inicio = ?
                LIMIT 1
            ), 4) AS meta_configurada,
            (
                SELECT sm.motivo
                FROM SemanasMeta sm
                WHERE sm.semana_inicio = ?
                LIMIT 1
            ) AS motivo_semana,
            EXISTS(
                SELECT 1
                FROM PeriodosFerias pf
                WHERE (pf.IdUsuario IS NULL OR pf.IdUsuario = u.Id)
                  AND ? BETWEEN pf.data_inicio AND pf.data_fim
            ) AS em_ferias,
            (
                SELECT pf.descricao
                FROM PeriodosFerias pf
                WHERE (pf.IdUsuario IS NULL OR pf.IdUsuario = u.Id)
                  AND ? BETWEEN pf.data_inicio AND pf.data_fim
                ORDER BY pf.IdUsuario DESC
                LIMIT 1
            ) AS descricao_ferias
        FROM Usuario u
    `;

    const paramsConsulta = [
        inicioSemanaUtc,
        fimSemanaUtc,
        inicioSemanaUtc,
        fimSemanaUtc,
        semanaInicio,
        semanaInicio,
        hojeStr,
        hojeStr,
    ];

    const processarRows = (data) =>
        (data || [])
            .map((row) => {
                const emFerias = Number(row.em_ferias) === 1;
                const metaHoras = emFerias ? 0 : Number(row.meta_configurada ?? 4);
                const segundosFechados = Number(row.segundos_fechados_semana || 0);
                const segundosAberto = Number(row.segundos_aberto_semana || 0);
                const ajusteSemanaSegundos = Number(row.ajuste_horas_semana_segundos || 0);
                const segundosSemana = Math.max(0, segundosFechados + segundosAberto + ajusteSemanaSegundos);
                const cumpridaSemana = segundosSemana >= metaHoras * 3600;
                const jaNotificadoSemana =
                    row.ultima_meta_notificada_semana &&
                    String(row.ultima_meta_notificada_semana).slice(0, 10) === semanaInicio;
                const jaNotificadoPendenciaSemana =
                    row.ultima_pendencia_notificada_semana &&
                    String(row.ultima_pendencia_notificada_semana).slice(0, 10) === semanaInicio;

                return {
                    Id: row.Id,
                    Nome: row.Nome,
                    Email: row.Email,
                    Cargo: row.Cargo,
                    Departamento: row.Departamento || DEPARTAMENTO_PADRAO,
                    horas: row.horas,
                    _segundos_totais: horaHHMMSSParaSegundos(row.horas),
                    semana_inicio: semanaInicio,
                    semana_fim: semanaFim,
                    horas_semana: formatarSegundosParaHHMMSS(segundosSemana),
                    horas_fechadas_semana: formatarSegundosParaHHMMSS(segundosFechados),
                    horas_aberto_semana: formatarSegundosParaHHMMSS(segundosAberto),
                    ajuste_horas_semana_segundos: ajusteSemanaSegundos,
                    segundos_semana: segundosSemana,
                    segundos_fechados_semana: segundosFechados,
                    segundos_aberto_semana: segundosAberto,
                    meta_semanal_horas: metaHoras,
                    motivo_semana: emFerias
                        ? (row.descricao_ferias || 'Período de férias')
                        : (row.motivo_semana || null),
                    em_ferias: emFerias,
                    cumprida_semana: cumpridaSemana,
                    ja_notificado_semana: jaNotificadoSemana,
                    ja_notificado_pendencia_semana: jaNotificadoPendenciaSemana,
                };
            })
            .sort((a, b) => {
                if (b.segundos_semana !== a.segundos_semana) {
                    return b.segundos_semana - a.segundos_semana;
                }
                if (b._segundos_totais !== a._segundos_totais) {
                    return b._segundos_totais - a._segundos_totais;
                }
                return String(a.Nome || '').localeCompare(String(b.Nome || ''), 'pt-BR');
            })
            .map(({ _segundos_totais, ...item }) => item);

    db.query(sqlComAjuste, paramsConsulta, (err, data) => {
        if (err) {
            if (err.code === 'ER_BAD_FIELD_ERROR') {
                return db.query(sqlSemAjuste, paramsConsulta, (errFallback, dataFallback) => {
                    if (errFallback) {
                        return callback(errFallback, null);
                    }
                    return callback(null, processarRows(dataFallback));
                });
            }
            return callback(err, null);
        }

        return callback(null, processarRows(data));
    });
}

// ============================================================================
// 4. JOBS AGENDADOS E LIMPEZA DE LOGS (> 1 DIA) NO TIDB
// ============================================================================

let limpezaLogsEmAndamento = false;

function limparLogsAntigos(callback, totalAcumulado = 0) {
    if (totalAcumulado === 0 && limpezaLogsEmAndamento) {
        if (callback) callback(null, 0);
        return;
    }

    if (totalAcumulado === 0) {
        limpezaLogsEmAndamento = true;
    }

    const sqlLimpar = `
        DELETE FROM LogsUsuario
        WHERE COALESCE(OcorridoEm, CriadoEm) < DATE_SUB(NOW(), INTERVAL ? DAY)
        LIMIT ?
    `;

    db.query(sqlLimpar, [RETENTION_LOGS_DIAS, LOTE_LIMPEZA_LOGS], (err, result) => {
        if (err) {
            limpezaLogsEmAndamento = false;
            if (err.code === 'ER_NO_SUCH_TABLE' || err.code === 'ER_BAD_FIELD_ERROR') {
                atualizarEstadoJob('limpezaLogs1Dia', true, 'tabela_indisponivel');
                if (callback) callback(null, totalAcumulado);
                return;
            }
            console.error('Erro ao limpar logs antigos (> 1 dia):', err.code || err.message);
            atualizarEstadoJob('limpezaLogs1Dia', false, err.code || err.message);
            if (callback) callback(err, totalAcumulado);
            return;
        }

        const removidosLote = Number(result?.affectedRows || 0);
        const novoTotal = totalAcumulado + removidosLote;

        if (removidosLote === LOTE_LIMPEZA_LOGS) {
            return limparLogsAntigos(callback, novoTotal);
        }

        limpezaLogsEmAndamento = false;
        if (novoTotal > 0) {
            console.info(`[LOGS] ${novoTotal} log(s) com mais de ${RETENTION_LOGS_DIAS} dia removido(s).`);
        }
        atualizarEstadoJob('limpezaLogs1Dia', true, `removidos=${novoTotal}`);
        if (callback) callback(null, novoTotal);
    });
}

let verificacaoMetasEmAndamento = false;

async function verificarENotificarMetasSemanais(callback) {
    if (verificacaoMetasEmAndamento) {
        if (callback) callback();
        return;
    }

    verificacaoMetasEmAndamento = true;

    buscarDadosSemanaisMembros(async (err, membros) => {
        if (err) {
            console.error('Erro ao consultar metas semanais para notificação:', err.code || err.message);
            atualizarEstadoJob('metasSemanais', false, err.code || err.message);
            verificacaoMetasEmAndamento = false;
            if (callback) callback();
            return;
        }

        const elegiveis = (membros || []).filter(
            (m) =>
                !m.em_ferias &&
                Number(m.meta_semanal_horas) > 0 &&
                m.cumprida_semana &&
                !m.ja_notificado_semana &&
                m.Email
        );

        let enviados = 0;
        let falhas = 0;

        for (const membro of elegiveis) {
            try {
                const lockResult = await new Promise((resolve, reject) => {
                    const sqlLock = `
                        UPDATE Usuario
                        SET ultima_meta_notificada_semana = ?
                        WHERE Id = ?
                          AND (ultima_meta_notificada_semana IS NULL OR ultima_meta_notificada_semana <> ?)
                    `;
                    db.query(sqlLock, [membro.semana_inicio, membro.Id, membro.semana_inicio], (upErr, resUp) => {
                        if (upErr) return reject(upErr);
                        resolve(resUp);
                    });
                });

                if (lockResult && lockResult.affectedRows > 0) {
                    const totalFormatado = formatarSegundosParaHHMMSS(membro.segundos_semana);
                    const cumpridasFormatado = formatarSegundosParaHHMMSS(membro.segundos_fechados_semana);
                    const abertoFormatado = formatarSegundosParaHHMMSS(membro.segundos_aberto_semana);
                    const periodoBR = `${formatarDataBR(membro.semana_inicio)} a ${formatarDataBR(membro.semana_fim)}`;

                    await enviarEmailBrevo({
                        toEmail: membro.Email,
                        toName: membro.Nome,
                        subject: `Meta semanal cumprida (${membro.meta_semanal_horas}h) - Meteoro (Encautech)`,
                        htmlContent: `
                            <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #222;">
                                <h2>Meta Semanal Cumprida - Meteoro</h2>
                                <p>Olá, <strong>${membro.Nome}</strong>.</p>
                                <p>Você atingiu a meta semanal de <strong>${membro.meta_semanal_horas}h</strong> referente à semana de <strong>${periodoBR}</strong>.</p>
                                <ul>
                                    <li><strong>Total contabilizado na semana (cumpridas + em aberto):</strong> ${totalFormatado}</li>
                                    <li><strong>Horas já encerradas na semana:</strong> ${cumpridasFormatado}</li>
                                    <li><strong>Horas em ponto aberto no momento:</strong> ${abertoFormatado}</li>
                                    <li><strong>Total acumulado geral:</strong> ${membro.horas || '00:00:00'}</li>
                                </ul>
                                ${membro.motivo_semana ? `<p><strong>Observação da semana:</strong> ${membro.motivo_semana}</p>` : ''}
                                <p>Parabéns pelo comprometimento na Encautech!</p>
                            </div>
                        `,
                    });

                    enviados += 1;
                    console.log(`E-mail de meta semanal enviada para ${membro.Email} (${membro.semana_inicio})`);
                }
            } catch (mailErr) {
                falhas += 1;
                console.error(`Erro ao enviar e-mail de meta para ${membro.Email}:`, mailErr.response?.data || mailErr.message);
            }
        }

        atualizarEstadoJob('metasSemanais', falhas === 0, `enviados=${enviados}, falhas=${falhas}`);
        verificacaoMetasEmAndamento = false;
        if (callback) callback();
    });
}

let avisosPendenciaEmAndamento = false;

function verificarEEnviarAvisosPendenciaEncerramento(expedienteCfg, callback) {
    const expediente = expedienteCfg || EXPEDIENTE_PADRAO;
    if (!ehHorarioEnvioEncerramentoSemana(expediente)) {
        if (callback) callback();
        return;
    }

    if (avisosPendenciaEmAndamento) {
        if (callback) callback();
        return;
    }

    avisosPendenciaEmAndamento = true;
    const resumoExpedienteTexto = formatarResumoExpediente(expediente);

    buscarDadosSemanaisMembros(async (err, membros) => {
        if (err) {
            console.error('Erro ao buscar membros para aviso individual de meta não cumprida:', err.code || err.message);
            atualizarEstadoJob('avisosPendenciaEncerramento', false, err.code || err.message);
            avisosPendenciaEmAndamento = false;
            if (callback) callback();
            return;
        }

        const pendentes = (membros || []).filter(
            (m) =>
                !m.em_ferias &&
                Number(m.meta_semanal_horas) > 0 &&
                Number(m.segundos_semana) < Number(m.meta_semanal_horas) * 3600 &&
                !m.ja_notificado_pendencia_semana &&
                m.Email
        );

        let enviados = 0;
        let falhas = 0;

        for (const membro of pendentes) {
            try {
                const lockResult = await new Promise((resolve, reject) => {
                    const sqlLock = `
                        UPDATE Usuario
                        SET ultima_pendencia_notificada_semana = ?
                        WHERE Id = ?
                          AND (ultima_pendencia_notificada_semana IS NULL OR ultima_pendencia_notificada_semana <> ?)
                    `;
                    db.query(sqlLock, [membro.semana_inicio, membro.Id, membro.semana_inicio], (upErr, resUp) => {
                        if (upErr) return reject(upErr);
                        resolve(resUp);
                    });
                });

                if (lockResult && lockResult.affectedRows > 0) {
                    const periodoBR = `${formatarDataBR(membro.semana_inicio)} a ${formatarDataBR(membro.semana_fim)}`;
                    const metaSegundos = Number(membro.meta_semanal_horas) * 3600;
                    const restanteSegundos = Math.max(0, metaSegundos - Number(membro.segundos_semana || 0));

                    await enviarEmailBrevo({
                        toEmail: membro.Email,
                        toName: membro.Nome,
                        subject: `Aviso: Meta semanal (${membro.meta_semanal_horas}h) não atingida - Meteoro (Encautech)`,
                        htmlContent: `
                            <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #222;">
                                <h2>Aviso de Meta Semanal - Meteoro</h2>
                                <p>Olá, <strong>${membro.Nome}</strong>.</p>
                                <p>No encerramento do expediente configurado (<strong>${resumoExpedienteTexto}</strong>, envio ${ATRASO_EMAIL_ENCERRAMENTO_MINUTOS} minutos após o fim), referente à semana de <strong>${periodoBR}</strong>, registramos que a meta semanal de <strong>${membro.meta_semanal_horas}h</strong> não foi atingida.</p>
                                <ul>
                                    <li><strong>Horas contabilizadas na semana:</strong> ${membro.horas_semana}</li>
                                    <li><strong>Meta da semana:</strong> ${membro.meta_semanal_horas}:00:00</li>
                                    <li><strong>Diferença para a meta:</strong> ${formatarSegundosParaHHMMSS(restanteSegundos)}</li>
                                </ul>
                                ${membro.motivo_semana ? `<p><strong>Observação da semana:</strong> ${membro.motivo_semana}</p>` : ''}
                                <p>Em caso de dúvida ou ajuste de registro, procure a diretoria / Gestão de Pessoas da Encautech.</p>
                            </div>
                        `,
                    });

                    enviados += 1;
                    console.log(`Aviso pessoal de meta não cumprida enviado para ${membro.Email} (${membro.semana_inicio})`);
                }
            } catch (mailErr) {
                falhas += 1;
                console.error(`Erro ao enviar aviso de pendência para ${membro.Email}:`, mailErr.response?.data || mailErr.message);
            }
        }

        atualizarEstadoJob('avisosPendenciaEncerramento', falhas === 0, `enviados=${enviados}, falhas=${falhas}`);
        avisosPendenciaEmAndamento = false;
        if (callback) callback();
    });
}

let relatorioEncerramentoEmAndamento = false;

function verificarEEnviarRelatorioEncerramentoGP(expedienteCfg, callback) {
    const expediente = expedienteCfg || EXPEDIENTE_PADRAO;
    if (!ehHorarioEnvioEncerramentoSemana(expediente)) {
        if (callback) callback();
        return;
    }

    if (relatorioEncerramentoEmAndamento) {
        if (callback) callback();
        return;
    }

    relatorioEncerramentoEmAndamento = true;
    const { semanaInicio, semanaFim } = obterIntervaloSemanaBrasilia();
    const resumoExpedienteTexto = formatarResumoExpediente(expediente);

    db.query(
        'SELECT semana_inicio FROM RelatoriosSemanaisGP WHERE semana_inicio = ? LIMIT 1',
        [semanaInicio],
        (checkErr, existing) => {
            if (checkErr) {
                console.error('Erro ao checar envio do relatório semanal GP:', checkErr.code || checkErr.message);
                atualizarEstadoJob('relatorioEncerramentoGP', false, checkErr.code || checkErr.message);
                relatorioEncerramentoEmAndamento = false;
                if (callback) callback();
                return;
            }

            if (existing && existing.length > 0) {
                atualizarEstadoJob('relatorioEncerramentoGP', true, `ja_enviado=${semanaInicio}`);
                relatorioEncerramentoEmAndamento = false;
                if (callback) callback();
                return;
            }

            buscarDadosSemanaisMembros(async (err, membros) => {
                if (err) {
                    console.error('Erro ao buscar dados semanais para relatório GP:', err.code || err.message);
                    atualizarEstadoJob('relatorioEncerramentoGP', false, err.code || err.message);
                    relatorioEncerramentoEmAndamento = false;
                    if (callback) callback();
                    return;
                }

                const ativosForaFerias = (membros || []).filter((m) => !m.em_ferias);

                if (ativosForaFerias.length === 0) {
                    atualizarEstadoJob('relatorioEncerramentoGP', true, 'sem_membros_ativos');
                    relatorioEncerramentoEmAndamento = false;
                    if (callback) callback();
                    return;
                }

                const metaGeralSemana = ativosForaFerias[0]?.meta_semanal_horas ?? 4;
                const motivoSemana = ativosForaFerias[0]?.motivo_semana || null;

                if (Number(metaGeralSemana) === 0) {
                    atualizarEstadoJob('relatorioEncerramentoGP', true, 'meta_zero');
                    relatorioEncerramentoEmAndamento = false;
                    if (callback) callback();
                    return;
                }

                const semHoras = ativosForaFerias
                    .filter((m) => Number(m.segundos_semana) === 0)
                    .sort((a, b) => a.Nome.localeCompare(b.Nome, 'pt-BR'));

                const abaixoDaMeta = ativosForaFerias
                    .filter((m) => Number(m.segundos_semana) > 0 && Number(m.segundos_semana) < Number(m.meta_semanal_horas) * 3600)
                    .sort((a, b) => b.segundos_semana - a.segundos_semana);

                const naMetaOuAcima = ativosForaFerias
                    .filter((m) => Number(m.segundos_semana) >= Number(m.meta_semanal_horas) * 3600)
                    .sort((a, b) => b.segundos_semana - a.segundos_semana);

                const emFeriasIndividuais = (membros || []).filter((m) => m.em_ferias);

                try {
                    const insertLock = await new Promise((resolve, reject) => {
                        db.query(
                            'INSERT IGNORE INTO RelatoriosSemanaisGP (semana_inicio, enviado_em) VALUES (?, NOW())',
                            [semanaInicio],
                            (insErr, resIns) => {
                                if (insErr) return reject(insErr);
                                resolve(resIns);
                            }
                        );
                    });

                    if (insertLock && insertLock.affectedRows > 0) {
                        const periodoBR = `${formatarDataBR(semanaInicio)} a ${formatarDataBR(semanaFim)}`;

                        const renderLista = (lista, vazioTexto, mostrarHoras = true) => {
                            if (!lista || lista.length === 0) {
                                return `<p style="color: #666; font-style: italic;">${vazioTexto}</p>`;
                            }
                            const itens = lista
                                .map((m) => {
                                    const detalheHoras = mostrarHoras
                                        ? ` — <strong>${m.horas_semana}</strong> (meta: ${m.meta_semanal_horas}h)`
                                        : '';
                                    return `<li><strong>${m.Nome}</strong> (${m.Cargo})${detalheHoras}</li>`;
                                })
                                .join('');
                            return `<ul>${itens}</ul>`;
                        };

                        await enviarEmailBrevo({
                            toEmail: GP_REPORT_EMAIL,
                            toName: 'Gestão de Pessoas - Encautech',
                            subject: `Relatório Semanal de Horas (${periodoBR}) - Meteoro`,
                            htmlContent: `
                                <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #222;">
                                    <h2>Relatório Semanal de Horas - Meteoro (Encautech)</h2>
                                    <p>Resumo semanal referente ao período de <strong>${periodoBR}</strong> (funcionamento configurado: <strong>${resumoExpedienteTexto}</strong>; envio ${ATRASO_EMAIL_ENCERRAMENTO_MINUTOS} minutos após o fim).</p>
                                    <p><strong>Meta vigente da semana:</strong> ${metaGeralSemana}h${motivoSemana ? ` (${motivoSemana})` : ''}</p>
                                    <hr />

                                    <h3 style="color: #c62828;">1. Não cumpriram nenhuma hora na semana (${semHoras.length})</h3>
                                    ${renderLista(semHoras, 'Nenhum membro ficou com 0h nesta semana.', false)}

                                    <h3 style="color: #ef6c00;">2. Cumpriram horas, mas ficaram abaixo da meta (${abaixoDaMeta.length})</h3>
                                    ${renderLista(abaixoDaMeta, 'Nenhum membro ficou parcialmente abaixo da meta.', true)}

                                    <h3 style="color: #2e7d32;">3. Cumpriram ou ficaram acima da meta (${naMetaOuAcima.length})</h3>
                                    ${renderLista(naMetaOuAcima, 'Nenhum membro atingiu a meta nesta semana.', true)}

                                    ${
                                        emFeriasIndividuais.length > 0
                                            ? `<hr /><p style="font-size: 13px; color: #555;"><strong>Membros em período de férias (isentos nesta semana):</strong> ${emFeriasIndividuais
                                                  .map((m) => m.Nome)
                                                  .join(', ')}</p>`
                                            : ''
                                    }
                                </div>
                            `,
                        });

                        atualizarEstadoJob('relatorioEncerramentoGP', true, `enviado=${semanaInicio}`);
                        console.log(`Relatório semanal GP enviado para ${GP_REPORT_EMAIL} (${semanaInicio})`);
                    }
                } catch (errEnvio) {
                    atualizarEstadoJob('relatorioEncerramentoGP', false, errEnvio.response?.data?.message || errEnvio.message);
                    console.error('Erro ao enviar relatório semanal para GP:', errEnvio.response?.data || errEnvio.message);
                } finally {
                    relatorioEncerramentoEmAndamento = false;
                    if (callback) callback();
                }
            });
        }
    );
}

let resetDomingoEmAndamento = false;

async function verificarEResetarHorasDomingo(callback) {
    if (!ehHorarioResetDomingo()) {
        if (callback) callback();
        return;
    }

    if (resetDomingoEmAndamento) {
        if (callback) callback();
        return;
    }

    resetDomingoEmAndamento = true;
    const { semanaInicio } = obterIntervaloSemanaBrasilia();

    try {
        const resTx = await executarEmTransacao(async (queryTx) => {
            const lockRes = await queryTx(
                'INSERT IGNORE INTO ResetsSemanais (semana_inicio, executado_em) VALUES (?, NOW())',
                [semanaInicio]
            );

            if (!lockRes || lockRes.affectedRows === 0) {
                return { executado: false, removidos: 0, fechadosAbertos: 0 };
            }

            const closedRes = await queryTx(
                'UPDATE Horarios SET Saida = Entrada WHERE Saida IS NULL'
            );
            try {
                await queryTx(
                    "UPDATE Usuario SET horas = '00:00:00', ajuste_horas_semana_segundos = 0, esta_na_sede = 0, ultimo_reset_horas_em = NOW()"
                );
            } catch (colErr) {
                if (colErr.code !== 'ER_BAD_FIELD_ERROR') throw colErr;
                await queryTx(
                    "UPDATE Usuario SET horas = '00:00:00', esta_na_sede = 0, ultimo_reset_horas_em = NOW()"
                );
            }
            const delRes = await queryTx(
                'DELETE FROM Horarios WHERE Entrada < DATE_SUB(NOW(), INTERVAL 15 DAY)'
            );

            return {
                executado: true,
                removidos: delRes?.affectedRows || 0,
                fechadosAbertos: closedRes?.affectedRows || 0,
            };
        });

        if (resTx.executado) {
            console.log(
                `Horas zeradas automaticamente no domingo às 23:50 (semana ${semanaInicio}), ${resTx.fechadosAbertos} ponto(s) residual(is) encerrado(s) e ${resTx.removidos} registro(s) com mais de 15 dias removido(s).`
            );
        }
        atualizarEstadoJob(
            'resetDomingo',
            true,
            `semana=${semanaInicio}, fechadosAbertos=${resTx.fechadosAbertos}, removidos=${resTx.removidos}`
        );
    } catch (txErr) {
        console.error('Erro na transação de reset dominical:', txErr.code || txErr.message);
        atualizarEstadoJob('resetDomingo', false, txErr.code || txErr.message);
    } finally {
        resetDomingoEmAndamento = false;
        if (callback) callback();
    }
}

let limpezaEmAndamento = false;

function limparPontosExpirados(callback) {
    if (limpezaEmAndamento) {
        if (callback) callback();
        return;
    }

    limpezaEmAndamento = true;
    obterConfigExpediente((cfgErr, expedienteCfg) => {
        if (cfgErr) {
            console.warn('Falha ao obter expediente na limpeza, usando padrão:', cfgErr.message);
        }
        const expediente = expedienteCfg || EXPEDIENTE_PADRAO;
        const { inicioHojeUtc, fimHojeUtc } = obterIntervaloSemanaBrasilia();
        const fechamentoJaAtivoHoje = jaPassouDoHorarioFimHoje(expediente, 0) ? 1 : 0;
        const podeEnviarEmailHoje = jaPassouDoHorarioFimHoje(expediente, ATRASO_EMAIL_ENCERRAMENTO_MINUTOS);

        const sqlBuscarParaFechar = `
            SELECT h.Id AS HorarioId, h.Entrada, h.Saida, h.aviso_ponto_aberto_enviado,
                   u.Id AS UsuarioId, u.Nome, u.Email
            FROM Horarios h
            INNER JOIN Usuario u ON u.Id = h.IdUsuario
            WHERE (
                h.Saida IS NULL
                AND (
                    h.Entrada < ?
                    OR (? = 1 AND h.Entrada >= ? AND h.Entrada < ?)
                )
            )
            OR (
                h.Saida IS NOT NULL
                AND h.Saida = h.Entrada
                AND h.aviso_ponto_aberto_enviado = 0
            )
        `;

        db.query(
            sqlBuscarParaFechar,
            [inicioHojeUtc, fechamentoJaAtivoHoje, inicioHojeUtc, fimHojeUtc],
            async (err, registros) => {
                if (err) {
                    console.error('Erro ao buscar pontos expirados:', err.code || err.message);
                    atualizarEstadoJob('limpezaExpirados', false, err.code || err.message);
                    limpezaEmAndamento = false;
                    if (callback) callback();
                    return;
                }

                if (!registros || registros.length === 0) {
                    atualizarEstadoJob('limpezaExpirados', true, 'sem_expirados');
                    limpezaEmAndamento = false;
                    if (callback) callback();
                    return;
                }

                let fechados = 0;
                let emailsEnviados = 0;
                let falhas = 0;
                const resumoExpedienteTexto = formatarResumoExpediente(expediente);

                for (const item of registros) {
                    try {
                        const jaEstavaFechadoSemAviso =
                            Boolean(item.Saida) && Number(item.aviso_ponto_aberto_enviado) === 0;

                        let fechouAgora = false;
                        if (!jaEstavaFechadoSemAviso) {
                            fechouAgora = await executarEmTransacao(async (queryTx) => {
                                const upHor = await queryTx(
                                    `
                                    UPDATE Horarios
                                    SET Saida = Entrada
                                    WHERE Id = ?
                                      AND Saida IS NULL
                                    `,
                                    [item.HorarioId]
                                );

                                if (!upHor || upHor.affectedRows === 0) {
                                    return false;
                                }

                                await queryTx('UPDATE Usuario SET esta_na_sede = 0 WHERE Id = ?', [item.UsuarioId]);
                                return true;
                            });
                            if (fechouAgora) {
                                fechados += 1;
                            }
                        }

                        const entradaAntesHoje = new Date(item.Entrada).getTime() < inicioHojeUtc.getTime();
                        const deveEnviarEmailItem =
                            (fechouAgora || jaEstavaFechadoSemAviso) &&
                            (entradaAntesHoje || podeEnviarEmailHoje);

                        if (deveEnviarEmailItem && item.Email) {
                            const marcouEnvio = await new Promise((resolve, reject) => {
                                db.query(
                                    `
                                    UPDATE Horarios
                                    SET aviso_ponto_aberto_enviado = 1
                                    WHERE Id = ?
                                      AND aviso_ponto_aberto_enviado = 0
                                    `,
                                    [item.HorarioId],
                                    (upErr, resUp) => {
                                        if (upErr) return reject(upErr);
                                        resolve(Boolean(resUp && resUp.affectedRows > 0));
                                    }
                                );
                            });

                            if (marcouEnvio) {
                                const entradaFormatada = formatarEntradaBrasilia(item.Entrada);
                                await enviarEmailBrevo({
                                    toEmail: item.Email,
                                    toName: item.Nome,
                                    subject: 'Aviso: Ponto eletrônico deixado em aberto - Meteoro (Encautech)',
                                    htmlContent: `
                                        <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #222;">
                                            <h2>Ponto Eletrônico em Aberto - Meteoro</h2>
                                            <p>Olá, <strong>${item.Nome}</strong>.</p>
                                            <p>Identificamos que o seu ponto aberto em <strong>${entradaFormatada}</strong> não foi encerrado até o fim do funcionamento configurado (${resumoExpedienteTexto}).</p>
                                            <p>Para evitar contagem indevida no ranking de horas e liberar o seu próximo acesso, o sistema encerrou esse registro automaticamente sem contabilizar horas.</p>
                                            <p>Caso precise ajustar algum horário válido desse dia, entre em contato com a diretoria.</p>
                                        </div>
                                    `,
                                });
                                emailsEnviados += 1;
                                console.log(`Aviso de ponto aberto enviado via Brevo para ${item.Email}`);
                            }
                        }
                    } catch (procErr) {
                        falhas += 1;
                        console.error(`Erro ao processar ponto expirado (${item.Email}):`, procErr.response?.data || procErr.message);
                    }
                }

                atualizarEstadoJob(
                    'limpezaExpirados',
                    falhas === 0,
                    `fechados=${fechados}, emails=${emailsEnviados}, falhas=${falhas}`
                );
                limpezaEmAndamento = false;
                if (callback) callback();
            }
        );
    });
}

// ============================================================================
// 5. ROTAS PÚBLICAS, AUTENTICAÇÃO, PONTO E LOGS
// ============================================================================

app.get('/health', (req, res) => {
    db.query('SELECT 1', (err) => {
        if (err) {
            console.error('Healthcheck falhou no banco:', err.code || err.message);
            return res.status(500).json({ status: 'error', db: 'disconnected' });
        }
        obterConfigExpediente((_, expedienteCfg) => {
            const expediente = expedienteCfg || EXPEDIENTE_PADRAO;
            limparLogsAntigos(() => {
                limparPontosExpirados(() => {
                    verificarENotificarMetasSemanais(() => {
                        verificarEEnviarAvisosPendenciaEncerramento(expediente, () => {
                            verificarEEnviarRelatorioEncerramentoGP(expediente, () => {
                                verificarEResetarHorasDomingo();
                            });
                        });
                    });
                });
            });
        });
        return res.status(200).json({
            status: 'ok',
            timestamp: new Date().toISOString(),
            jobs: estadoJobs,
        });
    });
});

app.post('/logs-usuario', logsLimiter, (req, res) => {
    const body = req.body || {};
    const usuarioIdLimpo = parseIdPositivo(body.usuarioId ?? body.UsuarioId);
    const origemLimpa = String(body.origem ?? body.Origem ?? 'Frontend').trim().slice(0, 64) || 'Frontend';
    const acaoLimpa = String(body.acao ?? body.Acao ?? '').trim().slice(0, 100);
    const statusLimpo = String(body.status ?? body.Status ?? 'info').trim().slice(0, 32) || 'info';

    if (!acaoLimpa) {
        return res.status(400).json({ message: 'Informe a ação do log.' });
    }

    let detalhesObjeto = {};
    if (body.detalhes && typeof body.detalhes === 'object' && !Array.isArray(body.detalhes)) {
        detalhesObjeto = body.detalhes;
    } else if (typeof body.detalhes === 'string' && body.detalhes.trim()) {
        detalhesObjeto = { mensagem: body.detalhes.trim() };
    }

    let dataOcorrido = new Date();
    if (body.ocorridoEm) {
        const parsedDate = new Date(body.ocorridoEm);
        if (!Number.isNaN(parsedDate.getTime())) {
            dataOcorrido = parsedDate;
        }
    }

    const detalhesJson = JSON.stringify(detalhesObjeto).slice(0, 4000);

    console.log(
        `[LOG_USUARIO] origem=${origemLimpa} | usuarioId=${usuarioIdLimpo || '-'} | acao=${acaoLimpa} | status=${statusLimpo} | detalhes=${detalhesJson}`
    );

    const sql = `
        INSERT INTO LogsUsuario (UsuarioId, Origem, Acao, Status, Detalhes, OcorridoEm)
        VALUES (?, ?, ?, ?, ?, ?)
    `;

    db.query(
        sql,
        [usuarioIdLimpo, origemLimpa, acaoLimpa, statusLimpo, detalhesJson, dataOcorrido],
        (err, result) => {
            if (err) {
                if (err.code === 'ER_NO_SUCH_TABLE' || err.code === 'ER_BAD_FIELD_ERROR') {
                    return res.status(201).json({
                        registrado: true,
                        persistidoEmBanco: false,
                    });
                }
                console.error('Erro ao salvar log de usuário:', err.code || err.message);
                return res.status(500).json({ message: 'Erro ao registrar log de usuário.' });
            }

            return res.status(201).json({
                registrado: true,
                persistidoEmBanco: true,
                id: result?.insertId || null,
            });
        }
    );
});

app.get('/config-minimo-ponto', (req, res) => {
    obterTempoMinimoPontoSegundos((err, segundos, minutos) => {
        if (err) {
            return res.status(500).json({ message: 'Erro ao consultar tempo mínimo de ponto.' });
        }
        return res.json({
            tempoMinimoMinutos: minutos,
            tempoMinimoSegundos: segundos,
        });
    });
});

app.get('/config-funcionamento', (req, res) => {
    obterConfigExpediente((err, expediente) => {
        if (err) {
            return res.status(500).json({ message: 'Erro ao consultar dias e horário de funcionamento.' });
        }
        return res.json({
            diasSemana: expediente.diasSemana,
            horaInicio: expediente.horaInicio,
            horaFim: expediente.horaFim,
            resumo: formatarResumoExpediente(expediente),
            abertoAgora: estaDentroDoExpedienteConfigurado(expediente),
        });
    });
});

app.get('/config-locais-ponto', (req, res) => {
    obterLocaisPermitidosAtivos((err, locais) => {
        if (err) {
            return res.status(500).json({ message: 'Erro ao consultar locais permitidos.' });
        }
        const primeiro = locais[0] || {
            Latitude: SEDE_LAT_PADRAO,
            Longitude: SEDE_LNG_PADRAO,
            RaioMetros: RAIO_PERMITIDO_METROS_PADRAO,
        };
        return res.json({
            locais,
            sedeLat: Number(primeiro.Latitude),
            sedeLng: Number(primeiro.Longitude),
            raioPermitidoMetros: Number(primeiro.RaioMetros),
        });
    });
});

app.post('/esqueci-senha', emailLimiter, (req, res) => {
    const emailLimpo = normalizarEmail(req.body?.email);
    if (!emailLimpo) {
        return res.status(400).json({ message: 'Informe o e-mail.' });
    }

    db.query(
        'SELECT Id, Nome, Email FROM Usuario WHERE LOWER(TRIM(Email)) = ? LIMIT 1',
        [emailLimpo],
        async (err, results) => {
            if (err) {
                console.error('Erro ao buscar usuário:', err);
                return res.status(500).json({ message: 'Erro interno no servidor.' });
            }

            if (!results || results.length === 0) {
                return res.json({
                    message: 'Se o e-mail estiver cadastrado, enviaremos o código de redefinição.',
                });
            }

            const usuario = results[0];
            const codigo = String(crypto.randomInt(100000, 999999));
            const expiracao = new Date(Date.now() + 15 * 60 * 1000);

            db.query(
                'UPDATE Usuario SET reset_token = ?, reset_expires = ? WHERE Id = ?',
                [codigo, expiracao, usuario.Id],
                async (updateErr) => {
                    if (updateErr) {
                        console.error('Erro ao salvar token:', updateErr);
                        return res.status(500).json({ message: 'Erro ao gerar código.' });
                    }

                    try {
                        await enviarEmailBrevo({
                            toEmail: usuario.Email,
                            toName: usuario.Nome,
                            subject: 'Código para trocar sua senha - Meteoro (Encautech)',
                            htmlContent: `
                                <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #222;">
                                    <h2>Troca de Senha - Meteoro</h2>
                                    <p>Olá, <strong>${usuario.Nome}</strong>.</p>
                                    <p>Use o código abaixo na tela de redefinição de senha do Meteoro (válido por <strong>15 minutos</strong>):</p>
                                    <p style="font-size: 24px; font-weight: bold; letter-spacing: 4px; color: #db562b;">${codigo}</p>
                                    <p>Se você não solicitou essa troca, ignore este e-mail.</p>
                                </div>
                            `,
                        });

                        console.log(`Código de redefinição enviado via Brevo para ${usuario.Email}`);
                        return res.json({
                            message: 'Código de verificação enviado para o seu e-mail.',
                        });
                    } catch (mailErr) {
                        console.error('Erro ao enviar e-mail via Brevo:', mailErr.response?.data || mailErr.message);
                        return res.status(500).json({ message: 'Falha ao enviar o e-mail de redefinição.' });
                    }
                }
            );
        }
    );
});

app.post('/redefinir-senha', loginLimiter, async (req, res) => {
    const { email, codigo, novaSenha } = req.body || {};

    if (!email || !codigo || !novaSenha) {
        return res.status(400).json({ message: 'Preencha e-mail, código e nova senha.' });
    }

    const senhaTexto = String(novaSenha);

    if (senhaTexto.length < 6) {
        return res.status(400).json({ message: 'A nova senha deve ter pelo menos 6 caracteres.' });
    }

    if (senhaTexto === '123456') {
        return res.status(400).json({ message: 'Escolha uma senha diferente da senha padrão inicial.' });
    }

    const emailLimpo = normalizarEmail(email);
    const codigoLimpo = String(codigo).trim();

    try {
        const resultado = await executarEmTransacao(async (queryTx) => {
            const results = await queryTx(
                'SELECT Id, Senha, reset_token, reset_expires FROM Usuario WHERE LOWER(TRIM(Email)) = ? LIMIT 1 FOR UPDATE',
                [emailLimpo]
            );

            if (!results || results.length === 0) {
                return { ok: false, status: 400, message: 'Dados inválidos ou código expirado.' };
            }

            const usuario = results[0];
            const agora = new Date();
            const expirou = !usuario.reset_expires || new Date(usuario.reset_expires) < agora;

            if (!usuario.reset_token || usuario.reset_token !== codigoLimpo || expirou) {
                return { ok: false, status: 400, message: 'Código inválido ou expirado.' };
            }

            if (usuario.Senha && bcrypt.compareSync(senhaTexto, String(usuario.Senha))) {
                return { ok: false, status: 400, message: 'Escolha uma senha diferente da senha atual.' };
            }

            const novoHash = bcrypt.hashSync(senhaTexto, 10);

            const upRes = await queryTx(
                `
                UPDATE Usuario
                SET Senha = ?, reset_token = NULL, reset_expires = NULL, primeiro_login = 0
                WHERE Id = ?
                  AND reset_token = ?
                  AND reset_expires > NOW()
                `,
                [novoHash, usuario.Id, codigoLimpo]
            );

            if (!upRes || upRes.affectedRows === 0) {
                return { ok: false, status: 400, message: 'Código inválido ou expirado.' };
            }

            return { ok: true, status: 200, message: 'Senha alterada com sucesso! Você já pode entrar.' };
        });

        if (!resultado.ok) {
            return res.status(resultado.status).json({ message: resultado.message });
        }

        return res.json({ message: resultado.message });
    } catch (err) {
        console.error('Erro ao redefinir senha:', err);
        return res.status(500).json({ message: 'Erro interno ao salvar a nova senha.' });
    }
});

app.post('/login', loginLimiter, (req, res) => {
    const emailNormalizado = normalizarEmail(req.body?.email);
    const senha = req.body?.senha;

    if (!emailNormalizado || !senha) {
        return res.status(401).json({ message: 'E-mail ou senha inválidos.' });
    }

    limparPontosExpirados(() => {
        const sql = `
            SELECT Id, Nome, Email, Cargo, Departamento, Senha, esta_na_sede, isAdmin, primeiro_login, horas
            FROM Usuario
            WHERE LOWER(TRIM(Email)) = ?
            LIMIT 1
        `;

        db.query(sql, [emailNormalizado], (err, data) => {
            if (err) {
                console.error('Erro no login:', err);
                return res.status(500).json({ message: 'Erro interno no login.' });
            }

            if (!data || data.length === 0) {
                return res.status(401).json({ message: 'E-mail ou senha inválidos.' });
            }

            const user = data[0];
            const senhaValida = bcrypt.compareSync(String(senha), String(user.Senha || ''));
            if (!senhaValida) {
                return res.status(401).json({ message: 'E-mail ou senha inválidos.' });
            }

            return res.json({
                Id: user.Id,
                Nome: user.Nome,
                Email: user.Email,
                Cargo: user.Cargo,
                Departamento: user.Departamento || DEPARTAMENTO_PADRAO,
                isAdmin: Number(user.isAdmin) === 1,
                esta_na_sede: Number(user.esta_na_sede) === 1,
                primeiro_login: Number(user.primeiro_login) === 1,
                horas: user.horas,
            });
        });
    });
});

app.post('/marcar-presenca', pontoLimiter, async (req, res) => {
    const idSessao = parseIdPositivo(req.body?.Id);
    const emailNormalizado = normalizarEmail(req.body?.email);
    const senha = req.body?.senha;
    const latInformada = normalizarCoordenada(req.body?.latitude, -90, 90);
    const lngInformada = normalizarCoordenada(req.body?.longitude, -180, 180);

    if (!idSessao && (!emailNormalizado || !senha)) {
        return res.json('Informações incorretas');
    }

    const expedienteCfg = await new Promise((resolve) => {
        obterConfigExpediente((_, cfg) => resolve(cfg || EXPEDIENTE_PADRAO));
    });

    if (!estaDentroDoExpedienteConfigurado(expedienteCfg)) {
        return res.status(403).json({
            message: `Registro de ponto permitido apenas ${formatarResumoExpediente(expedienteCfg)}.`,
        });
    }

    if (latInformada !== null && lngInformada !== null) {
        const locaisAtivos = await new Promise((resolve) => {
            obterLocaisPermitidosAtivos((_, lista) => resolve(lista || []));
        });
        const checkGeo = avaliarLocalizacaoContraLocais(latInformada, lngInformada, locaisAtivos);
        if (!checkGeo.permitido) {
            return res.status(403).json({
                message:
                    checkGeo.distancia !== null
                        ? `É necessário estar em um local autorizado para abrir o ponto (distância atual: ${checkGeo.distancia}m).`
                        : 'É necessário estar em um local autorizado para abrir o ponto.',
            });
        }
    }

    await new Promise((resolve) => limparPontosExpirados(resolve));

    try {
        const resultado = await executarEmTransacao(async (queryTx) => {
            const rows = idSessao
                ? await queryTx(
                    'SELECT Id, Senha, esta_na_sede, horas, primeiro_login FROM Usuario WHERE Id = ? LIMIT 1 FOR UPDATE',
                    [idSessao]
                )
                : await queryTx(
                    'SELECT Id, Senha, esta_na_sede, horas, primeiro_login FROM Usuario WHERE LOWER(TRIM(Email)) = ? LIMIT 1 FOR UPDATE',
                    [emailNormalizado]
                );

            if (!rows || rows.length === 0) {
                return { tipo: 'invalido' };
            }

            const user = rows[0];

            if (!idSessao) {
                const senhaValida = bcrypt.compareSync(String(senha), String(user.Senha || ''));
                if (!senhaValida) {
                    return { tipo: 'invalido' };
                }
            }

            if (Number(user.primeiro_login) === 1) {
                return { tipo: 'primeiro_login' };
            }

            if (Number(user.esta_na_sede) === 1) {
                return { tipo: 'ja_em_aberto' };
            }

            const upRes = await queryTx(
                'UPDATE Usuario SET esta_na_sede = 1 WHERE Id = ? AND esta_na_sede <> 1',
                [user.Id]
            );

            if (!upRes || upRes.affectedRows === 0) {
                return { tipo: 'ja_em_aberto' };
            }

            await queryTx('INSERT INTO Horarios (IdUsuario, Entrada) VALUES (?, NOW())', [user.Id]);

            return {
                tipo: 'ok',
                usuario: [{
                    Id: user.Id,
                    esta_na_sede: 1,
                    horas: user.horas,
                }],
            };
        });

        if (resultado.tipo === 'primeiro_login') {
            return res.status(428).json({
                primeiroLogin: true,
                requiresPasswordChange: true,
                message: 'Primeiro acesso detectado: troque sua senha antes de registrar presença.',
            });
        }

        if (resultado.tipo === 'ja_em_aberto') {
            return res.status(409).json({
                jaEmAberto: true,
                message: 'Você já possui um ponto aberto no momento.',
            });
        }

        if (resultado.tipo === 'ok') {
            return res.json(resultado.usuario);
        }

        return res.json('Informações incorretas');
    } catch (txErr) {
        console.error('Erro na transação ao marcar presença:', txErr);
        return res.status(500).json({ message: 'Erro interno ao registrar presença.' });
    }
});

app.post('/marcar-saida', async (req, res) => {
    const idLimpo = parseIdPositivo(req.body?.Id);
    const temCampoEmail = Object.prototype.hasOwnProperty.call(req.body || {}, 'email');
    const emailInformado = normalizarEmail(req.body?.email);
    const descartarHoras = Boolean(req.body?.descartarHoras);
    const latInformada = normalizarCoordenada(req.body?.latitude, -90, 90);
    const lngInformada = normalizarCoordenada(req.body?.longitude, -180, 180);

    if (!idLimpo) {
        return res.json('Informações incorretas');
    }

    if (temCampoEmail && !emailInformado) {
        return res.json('Informações incorretas');
    }

    if (latInformada !== null && lngInformada !== null) {
        const locaisAtivos = await new Promise((resolve) => {
            obterLocaisPermitidosAtivos((_, lista) => resolve(lista || []));
        });
        const checkGeo = avaliarLocalizacaoContraLocais(latInformada, lngInformada, locaisAtivos);
        if (!checkGeo.permitido) {
            return res.status(403).json({
                message:
                    checkGeo.distancia !== null
                        ? `É necessário estar em um local autorizado para fechar o ponto (distância atual: ${checkGeo.distancia}m).`
                        : 'É necessário estar em um local autorizado para fechar o ponto.',
            });
        }
    }

    await new Promise((resolve) => limparPontosExpirados(resolve));

    try {
        const { minimoSegundos, minimoMinutos } = await new Promise((resolve, reject) => {
            obterTempoMinimoPontoSegundos((err, segs, mins) => {
                if (err) return reject(err);
                resolve({ minimoSegundos: segs, minimoMinutos: mins });
            });
        });

        const outcome = await executarEmTransacao(async (queryTx) => {
            const data = await queryTx(
                'SELECT Id, Email, esta_na_sede FROM Usuario WHERE Id = ? LIMIT 1 FOR UPDATE',
                [idLimpo]
            );

            if (!data || data.length === 0) {
                return { status: 'invalido' };
            }

            const usuario = data[0];

            if (temCampoEmail && normalizarEmail(usuario.Email) !== emailInformado) {
                return { status: 'invalido' };
            }

            if (Number(usuario.esta_na_sede) === 0) {
                return { status: 'invalido' };
            }

            const horarios = await queryTx(
                'SELECT Id, Entrada FROM Horarios WHERE Saida IS NULL AND IdUsuario = ? ORDER BY Id DESC LIMIT 1 FOR UPDATE',
                [idLimpo]
            );

            if (!horarios || horarios.length === 0) {
                await queryTx('UPDATE Usuario SET esta_na_sede = 0 WHERE Id = ?', [idLimpo]);
                return { status: 'sem_aberto' };
            }

            const horarioAberto = horarios[0];
            const agora = new Date();
            const segundosDecorridos = calcularDiferencaSegundos(horarioAberto.Entrada, agora, 12);

            if (segundosDecorridos < minimoSegundos && !descartarHoras) {
                return {
                    status: 'abaixo_minimo',
                    segundosDecorridos,
                    segundosRestantes: minimoSegundos - segundosDecorridos,
                    minimoMinutos,
                };
            }

            const upSaida = await queryTx(
                'UPDATE Horarios SET Saida = NOW() WHERE Id = ? AND Saida IS NULL',
                [horarioAberto.Id]
            );

            if (!upSaida || upSaida.affectedRows === 0) {
                return { status: 'ja_fechado' };
            }

            const rowsSaida = await queryTx('SELECT Saida FROM Horarios WHERE Id = ? LIMIT 1', [horarioAberto.Id]);
            const segundosFinais = calcularDiferencaSegundos(
                horarioAberto.Entrada,
                rowsSaida?.[0]?.Saida || agora,
                12
            );

            if (segundosFinais < minimoSegundos || descartarHoras) {
                await queryTx(
                    'UPDATE Horarios SET Saida = Entrada WHERE Id = ?',
                    [horarioAberto.Id]
                );
                await queryTx('UPDATE Usuario SET esta_na_sede = 0 WHERE Id = ?', [idLimpo]);
                return { status: 'ok_sem_horas' };
            }

            const horaFormatada = formatarSegundosParaHHMMSS(segundosFinais);
            await queryTx(
                'UPDATE Usuario SET esta_na_sede = 0, horas = ADDTIME(horas, ?) WHERE Id = ?',
                [horaFormatada, idLimpo]
            );

            return { status: 'ok_com_horas', horaFormatada };
        });

        if (outcome.status === 'sem_aberto') {
            return res.status(400).json({ message: 'Registro de entrada em aberto não encontrado' });
        }
        if (outcome.status === 'invalido' || outcome.status === 'ja_fechado') {
            return res.json('Informações incorretas');
        }
        if (outcome.status === 'abaixo_minimo') {
            const decorridoFormatado = formatarSegundosParaHHMMSS(outcome.segundosDecorridos);
            const restanteFormatado = formatarSegundosParaHHMMSS(outcome.segundosRestantes);
            const minimoFormatado = formatarSegundosParaHHMMSS(outcome.minimoMinutos * 60);
            return res.status(409).json({
                requerConfirmacaoMinimo30Min: true,
                tempoMinimoMinutos: outcome.minimoMinutos,
                tempoDecorrido: decorridoFormatado,
                tempoRestante: restanteFormatado,
                message: `O ponto está aberto há ${decorridoFormatado} (mínimo de ${minimoFormatado} para contabilizar horas). Deseja fechar sem contabilizar ou continuar com o ponto aberto?`,
            });
        }

        if (outcome.status === 'ok_com_horas') {
            verificarENotificarMetasSemanais();
        }

        return res.json('Saida marcada com sucesso');
    } catch (txErr) {
        console.error('Erro na transação ao marcar saída:', txErr);
        return res.status(500).json({ message: 'Erro interno ao registrar saída.' });
    }
});

app.get('/membros-presentes', (req, res) => {
    limparPontosExpirados(() => {
        const sql = 'SELECT Usuario.Id as Id, Nome, Email, Cargo, Departamento, horas, Entrada FROM Usuario INNER JOIN Horarios on Usuario.Id = Horarios.IdUsuario WHERE esta_na_sede = 1 AND isnull(Horarios.Saida)';
        db.query(sql, (err, data) => {
            if (err) {
                console.error('Erro na consulta membros presentes:', err);
                return res.status(500).json({ message: 'Erro interno na consulta de membros presentes.' });
            }
            return res.json(data);
        });
    });
});

app.get('/ranking-membros', (req, res) => {
    buscarDadosSemanaisMembros((err, resultado) => {
        if (err) {
            console.error('Erro na consulta ranking dos membros:', err);
            return res.status(500).json({ message: 'Erro interno na consulta do ranking.' });
        }
        verificarENotificarMetasSemanais();
        return res.json(resultado);
    });
});

// ============================================================================
// 6. ROTAS ADMINISTRATIVAS (LOGS, CONFIGURAÇÕES, LOCAIS, PONTO E USUÁRIOS)
// ============================================================================

app.post('/admin/logs/listar', adminLimiter, (req, res) => {
    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) {
            return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        }
        if (!admin) {
            return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });
        }

        const limiteBruto = Number(req.body?.limite);
        const limite = Number.isInteger(limiteBruto) && limiteBruto > 0
            ? Math.min(limiteBruto, 500)
            : 200;

        const sqlComJoin = `
            SELECT
                l.Id,
                l.UsuarioId,
                u.Nome AS NomeUsuario,
                u.Email AS EmailUsuario,
                l.Origem,
                l.Acao,
                l.Status,
                l.Detalhes,
                l.OcorridoEm,
                l.CriadoEm
            FROM LogsUsuario l
            LEFT JOIN Usuario u ON u.Id = l.UsuarioId
            ORDER BY l.OcorridoEm DESC, l.Id DESC
            LIMIT ?
        `;

        const sqlSemJoin = `
            SELECT
                Id,
                UsuarioId,
                NULL AS NomeUsuario,
                NULL AS EmailUsuario,
                Origem,
                Acao,
                Status,
                Detalhes,
                OcorridoEm,
                CriadoEm
            FROM LogsUsuario
            ORDER BY OcorridoEm DESC, Id DESC
            LIMIT ?
        `;

        const formatarLogs = (rows) =>
            (rows || []).map((row) => {
                let detalhesObj = null;
                if (row.Detalhes && typeof row.Detalhes === 'object') {
                    detalhesObj = row.Detalhes;
                } else if (typeof row.Detalhes === 'string' && row.Detalhes.trim()) {
                    try {
                        detalhesObj = JSON.parse(row.Detalhes);
                    } catch {
                        detalhesObj = row.Detalhes;
                    }
                }
                return { ...row, Detalhes: detalhesObj };
            });

        db.query(sqlComJoin, [limite], (err, rows) => {
            if (err) {
                if (err.code === 'ER_NO_SUCH_TABLE') {
                    return res.json({ logs: [] });
                }
                if (err.code === 'ER_BAD_FIELD_ERROR') {
                    return db.query(sqlSemJoin, [limite], (errFallback, rowsFallback) => {
                        if (errFallback) {
                            console.error('Erro ao listar logs:', errFallback);
                            return res.status(500).json({ message: 'Erro ao buscar logs do sistema.' });
                        }
                        return res.json({ logs: formatarLogs(rowsFallback) });
                    });
                }
                console.error('Erro ao listar logs:', err);
                return res.status(500).json({ message: 'Erro ao buscar logs do sistema.' });
            }

            return res.json({ logs: formatarLogs(rows) });
        });
    });
});

app.post('/admin/logs/limpar-antigos', adminLimiter, (req, res) => {
    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) {
            return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        }
        if (!admin) {
            return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });
        }

        limparLogsAntigos((err, removidos) => {
            if (err) {
                return res.status(500).json({ message: 'Erro ao limpar logs com mais de 1 dia.' });
            }
            registrarAuditoriaAdmin(admin, 'LIMPAR_LOGS_1_DIA', `removidos=${removidos}`);
            return res.json({
                message: `Limpeza concluída. ${removidos} log(s) com mais de 1 dia removido(s).`,
                removidos,
            });
        });
    });
});

app.post('/admin/config-minimo-ponto', adminLimiter, (req, res) => {
    const { tempoMinimoMinutos } = req.body || {};
    const num = Number(tempoMinimoMinutos);

    if (!Number.isInteger(num) || num < 0 || num > 240) {
        return res.status(400).json({
            message: 'Informe um tempo mínimo válido em minutos (número inteiro entre 0 e 240).',
        });
    }

    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) {
            return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        }
        if (!admin) {
            return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });
        }

        const sql = `
            INSERT INTO ConfiguracoesSistema (chave, valor, atualizado_em)
            VALUES ('tempo_minimo_ponto_minutos', ?, NOW())
            ON DUPLICATE KEY UPDATE valor = VALUES(valor), atualizado_em = NOW()
        `;

        db.query(sql, [String(num)], (err) => {
            if (err) {
                console.error('Erro ao salvar tempo mínimo de ponto:', err);
                return res.status(500).json({ message: 'Erro ao atualizar configuração do sistema.' });
            }
            registrarAuditoriaAdmin(admin, 'CONFIG_MINIMO_PONTO', `tempoMinimoMinutos=${num}`);
            return res.json({
                message: `Tempo mínimo de ponto atualizado para ${num} minuto(s).`,
                tempoMinimoMinutos: num,
                tempoMinimoSegundos: num * 60,
            });
        });
    });
});

app.post('/admin/config-funcionamento', adminLimiter, (req, res) => {
    const { diasSemana, horaInicio, horaFim } = req.body || {};
    const diasLimpos = normalizarDiasSemana(diasSemana);
    const inicioLimpo = normalizarHoraHHMM(horaInicio);
    const fimLimpo = normalizarHoraHHMM(horaFim);

    if (!diasLimpos || diasLimpos.length === 0) {
        return res.status(400).json({
            message: 'Selecione pelo menos um dia da semana de funcionamento.',
        });
    }

    if (!inicioLimpo || !fimLimpo) {
        return res.status(400).json({
            message: 'Informe horários válidos de início e fim no formato HH:MM.',
        });
    }

    if (horaHHMMParaMinutos(inicioLimpo) === horaHHMMParaMinutos(fimLimpo)) {
        return res.status(400).json({
            message: 'O horário de início e o horário de fim não podem ser iguais.',
        });
    }

    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) {
            return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        }
        if (!admin) {
            return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });
        }

        const payloadExpediente = {
            diasSemana: diasLimpos,
            horaInicio: inicioLimpo,
            horaFim: fimLimpo,
        };

        const sql = `
            INSERT INTO ConfiguracoesSistema (chave, valor, atualizado_em)
            VALUES ('expediente_funcionamento', ?, NOW())
            ON DUPLICATE KEY UPDATE valor = VALUES(valor), atualizado_em = NOW()
        `;

        db.query(sql, [JSON.stringify(payloadExpediente)], (err) => {
            if (err) {
                console.error('Erro ao salvar funcionamento da EJ:', err);
                return res.status(500).json({ message: 'Erro ao salvar dias e horário de funcionamento.' });
            }
            const resumo = formatarResumoExpediente(payloadExpediente);
            registrarAuditoriaAdmin(
                admin,
                'CONFIG_FUNCIONAMENTO',
                `dias=${diasLimpos.join(',')}, inicio=${inicioLimpo}, fim=${fimLimpo}`
            );
            return res.json({
                message: `Funcionamento atualizado: ${resumo}.`,
                ...payloadExpediente,
                resumo,
                abertoAgora: estaDentroDoExpedienteConfigurado(payloadExpediente),
            });
        });
    });
});

app.post('/admin/locais/listar', adminLimiter, (req, res) => {
    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) {
            return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        }
        if (!admin) {
            return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });
        }

        const sql = `
            SELECT Id, Nome, Latitude, Longitude, RaioMetros, Ativo
            FROM LocaisPermitidos
            ORDER BY Id ASC
        `;

        db.query(sql, (err, rows) => {
            if (err) {
                if (err.code === 'ER_NO_SUCH_TABLE') {
                    return res.json({
                        locais: [{
                            Id: 0,
                            Nome: 'Sede Principal (Padrão)',
                            Latitude: SEDE_LAT_PADRAO,
                            Longitude: SEDE_LNG_PADRAO,
                            RaioMetros: RAIO_PERMITIDO_METROS_PADRAO,
                            Ativo: 1,
                        }],
                    });
                }
                console.error('Erro ao listar locais permitidos:', err);
                return res.status(500).json({ message: 'Erro ao buscar locais cadastrados.' });
            }

            const locais = (rows || []).map((r) => ({
                Id: r.Id,
                Nome: r.Nome,
                Latitude: Number(r.Latitude),
                Longitude: Number(r.Longitude),
                RaioMetros: normalizarRaioMetros(r.RaioMetros, RAIO_PERMITIDO_METROS_PADRAO),
                Ativo: Number(r.Ativo) === 1 ? 1 : 0,
            }));

            return res.json({ locais });
        });
    });
});

app.post('/admin/locais/criar', adminLimiter, (req, res) => {
    const { nome, latitude, longitude, raioMetros, ativo = 1 } = req.body || {};

    const nomeLimpo = String(nome || '').trim();
    const latNum = normalizarCoordenada(latitude, -90, 90);
    const lngNum = normalizarCoordenada(longitude, -180, 180);
    const raioNum = normalizarRaioMetros(raioMetros, RAIO_PERMITIDO_METROS_PADRAO);
    const ativoFlag = Number(ativo) === 0 ? 0 : 1;

    if (!nomeLimpo) {
        return res.status(400).json({ message: 'Informe um nome para o local.' });
    }
    if (latNum === null || lngNum === null) {
        return res.status(400).json({ message: 'Informe latitude (-90 a 90) e longitude (-180 a 180) válidas.' });
    }

    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) {
            return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        }
        if (!admin) {
            return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });
        }

        const sql = `
            INSERT INTO LocaisPermitidos (Nome, Latitude, Longitude, RaioMetros, Ativo)
            VALUES (?, ?, ?, ?, ?)
        `;

        db.query(sql, [nomeLimpo, latNum, lngNum, raioNum, ativoFlag], (err, result) => {
            if (err) {
                console.error('Erro ao cadastrar local:', err);
                return res.status(500).json({ message: 'Erro ao cadastrar coordenada.' });
            }
            registrarAuditoriaAdmin(
                admin,
                'CRIAR_LOCAL_PONTO',
                `id=${result.insertId}, nome=${nomeLimpo}, lat=${latNum}, lng=${lngNum}, raio=${raioNum}m, ativo=${ativoFlag}`
            );
            return res.status(201).json({
                message: `Local "${nomeLimpo}" cadastrado com sucesso.`,
                id: result.insertId,
            });
        });
    });
});

app.post('/admin/locais/editar', adminLimiter, (req, res) => {
    const { localId, nome, latitude, longitude, raioMetros, ativo = 1 } = req.body || {};

    const idLimpo = parseIdPositivo(localId);
    const nomeLimpo = String(nome || '').trim();
    const latNum = normalizarCoordenada(latitude, -90, 90);
    const lngNum = normalizarCoordenada(longitude, -180, 180);
    const raioNum = normalizarRaioMetros(raioMetros, RAIO_PERMITIDO_METROS_PADRAO);
    const ativoFlag = Number(ativo) === 0 ? 0 : 1;

    if (!idLimpo) {
        return res.status(400).json({ message: 'Informe um ID válido do local.' });
    }
    if (!nomeLimpo) {
        return res.status(400).json({ message: 'Informe um nome para o local.' });
    }
    if (latNum === null || lngNum === null) {
        return res.status(400).json({ message: 'Informe latitude (-90 a 90) e longitude (-180 a 180) válidas.' });
    }

    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) {
            return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        }
        if (!admin) {
            return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });
        }

        const sql = `
            UPDATE LocaisPermitidos
            SET Nome = ?, Latitude = ?, Longitude = ?, RaioMetros = ?, Ativo = ?
            WHERE Id = ?
        `;

        db.query(sql, [nomeLimpo, latNum, lngNum, raioNum, ativoFlag, idLimpo], (err, result) => {
            if (err) {
                console.error('Erro ao editar local:', err);
                return res.status(500).json({ message: 'Erro ao atualizar coordenada.' });
            }
            if (!result || result.affectedRows === 0) {
                return res.status(404).json({ message: 'Local não encontrado.' });
            }
            registrarAuditoriaAdmin(
                admin,
                'EDITAR_LOCAL_PONTO',
                `id=${idLimpo}, nome=${nomeLimpo}, lat=${latNum}, lng=${lngNum}, raio=${raioNum}m, ativo=${ativoFlag}`
            );
            return res.json({ message: `Local "${nomeLimpo}" atualizado com sucesso.` });
        });
    });
});

app.post('/admin/locais/excluir', adminLimiter, (req, res) => {
    const { localId } = req.body || {};
    const idLimpo = parseIdPositivo(localId);

    if (!idLimpo) {
        return res.status(400).json({ message: 'Informe um ID válido do local para exclusão.' });
    }

    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) {
            return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        }
        if (!admin) {
            return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });
        }

        db.query('DELETE FROM LocaisPermitidos WHERE Id = ?', [idLimpo], (err, result) => {
            if (err) {
                console.error('Erro ao excluir local:', err);
                return res.status(500).json({ message: 'Erro ao excluir coordenada.' });
            }
            if (!result || result.affectedRows === 0) {
                return res.status(404).json({ message: 'Local não encontrado.' });
            }
            registrarAuditoriaAdmin(admin, 'EXCLUIR_LOCAL_PONTO', `id=${idLimpo}`);
            return res.json({ message: 'Coordenada removida com sucesso.' });
        });
    });
});

app.post('/admin/resumo-dia', adminLimiter, (req, res) => {
    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) {
            return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        }
        if (!admin) {
            return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });
        }

        const { inicioHojeUtc, fimHojeUtc } = obterIntervaloSemanaBrasilia();

        const sql = `
            SELECT
                h.Id AS HorarioId,
                h.IdUsuario,
                u.Nome,
                u.Email,
                u.Cargo,
                u.Departamento,
                u.esta_na_sede,
                u.horas AS horas_totais,
                h.Entrada,
                h.Saida,
                h.aviso_ponto_aberto_enviado
            FROM Horarios h
            INNER JOIN Usuario u ON u.Id = h.IdUsuario
            WHERE h.Entrada >= ? AND h.Entrada < ?
            ORDER BY h.Entrada DESC
        `;

        db.query(sql, [inicioHojeUtc, fimHojeUtc], (err, rows) => {
            if (err) {
                console.error('Erro ao consultar resumo do dia:', err);
                return res.status(500).json({ message: 'Erro ao buscar registros do dia.' });
            }
            return res.json({ registros: rows || [] });
        });
    });
});

app.post('/admin/fechar-ponto', adminLimiter, (req, res) => {
    const { usuarioId, contabilizarHoras = false } = req.body || {};
    const idUsuarioLimpo = parseIdPositivo(usuarioId);

    if (!idUsuarioLimpo) {
        return res.status(400).json({ message: 'Informe um ID válido do membro (usuarioId).' });
    }

    autenticarAdmin(req.body, async (authErr, admin) => {
        if (authErr) {
            return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        }
        if (!admin) {
            return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });
        }

        try {
            const outcome = await executarEmTransacao(async (queryTx) => {
                const horarios = await queryTx(
                    'SELECT Id, Entrada FROM Horarios WHERE IdUsuario = ? AND Saida IS NULL ORDER BY Id DESC LIMIT 1 FOR UPDATE',
                    [idUsuarioLimpo]
                );

                if (!horarios || horarios.length === 0) {
                    await queryTx('UPDATE Usuario SET esta_na_sede = 0 WHERE Id = ?', [idUsuarioLimpo]);
                    return { tipo: 'sem_aberto' };
                }

                const horario = horarios[0];
                const agora = new Date();
                const deveContabilizar = Boolean(contabilizarHoras);
                const acrescimoFormatado = deveContabilizar
                    ? calcularDiferencaHHMMSS(horario.Entrada, agora, 12)
                    : '00:00:00';
                const saidaDestino = deveContabilizar ? agora : horario.Entrada;

                const upHor = await queryTx(
                    'UPDATE Horarios SET Saida = ? WHERE Id = ? AND Saida IS NULL',
                    [saidaDestino, horario.Id]
                );

                if (!upHor || upHor.affectedRows === 0) {
                    return { tipo: 'ja_encerrado' };
                }

                if (deveContabilizar) {
                    await queryTx(
                        'UPDATE Usuario SET esta_na_sede = 0, horas = ADDTIME(horas, ?) WHERE Id = ?',
                        [acrescimoFormatado, idUsuarioLimpo]
                    );
                } else {
                    await queryTx('UPDATE Usuario SET esta_na_sede = 0 WHERE Id = ?', [idUsuarioLimpo]);
                }

                return { tipo: 'fechado', deveContabilizar, acrescimoFormatado };
            });

            if (outcome.tipo === 'sem_aberto') {
                registrarAuditoriaAdmin(admin, 'FECHAR_PONTO_SEM_ABERTO', `usuarioId=${idUsuarioLimpo}`);
                return res.json({ message: 'Nenhum horário aberto encontrado; status esta_na_sede ajustado para 0.' });
            }

            if (outcome.tipo === 'ja_encerrado') {
                return res.status(409).json({ message: 'Este ponto já havia sido encerrado.' });
            }

            registrarAuditoriaAdmin(
                admin,
                'FECHAR_PONTO',
                `usuarioId=${idUsuarioLimpo}, contabilizarHoras=${outcome.deContabilizar}, acrescimo=${outcome.acrescimoFormatado}`
            );

            return res.json({
                message: outcome.deContabilizar
                    ? `Ponto encerrado e +${outcome.acrescimoFormatado} contabilizados.`
                    : 'Ponto encerrado sem adicionar horas ao ranking.',
            });
        } catch (txErr) {
            console.error('Erro na transação ao fechar ponto manualmente:', txErr);
            return res.status(500).json({ message: 'Erro ao encerrar o ponto do membro.' });
        }
    }, { usuarioIdEhAlvo: true });
});

app.post('/admin/ajustar-horas', adminLimiter, (req, res) => {
    const { usuarioId, horas, modo = 'definir' } = req.body || {};
    const idUsuarioLimpo = parseIdPositivo(usuarioId);
    const horaNormalizada = validarFormatoHoraHHMMSS(horas);

    if (!idUsuarioLimpo || !horaNormalizada) {
        return res.status(400).json({
            message: 'Informe usuarioId válido e horas no formato HH:MM:SS (ex.: 04:30:00).',
        });
    }

    if (modo !== 'definir' && modo !== 'somar') {
        return res.status(400).json({ message: 'Modo inválido. Use "definir" ou "somar".' });
    }

    autenticarAdmin(req.body, async (authErr, admin) => {
        if (authErr) {
            return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        }
        if (!admin) {
            return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });
        }

        const deltaSegundosInformado = horaHHMMSSParaSegundos(horaNormalizada);

        try {
            const outcome = await executarEmTransacao(async (queryTx) => {
                let rows;
                try {
                    rows = await queryTx(
                        'SELECT Id, horas, COALESCE(ajuste_horas_semana_segundos, 0) AS ajuste_semana FROM Usuario WHERE Id = ? LIMIT 1 FOR UPDATE',
                        [idUsuarioLimpo]
                    );
                } catch (colErr) {
                    if (colErr.code !== 'ER_BAD_FIELD_ERROR') throw colErr;
                    rows = await queryTx(
                        'SELECT Id, horas, 0 AS ajuste_semana FROM Usuario WHERE Id = ? LIMIT 1 FOR UPDATE',
                        [idUsuarioLimpo]
                    );
                }

                if (!rows || rows.length === 0) {
                    return { encontrado: false };
                }

                const usuario = rows[0];
                const atualSegundos = horaHHMMSSParaSegundos(usuario.horas);
                const ajusteSemanaAtual = Number(usuario.ajuste_semana || 0);

                let novoTotalSegundos;
                let deltaSemanaSegundos;

                if (modo === 'somar') {
                    novoTotalSegundos = Math.max(0, atualSegundos + deltaSegundosInformado);
                    deltaSemanaSegundos = novoTotalSegundos - atualSegundos;
                } else {
                    novoTotalSegundos = Math.max(0, deltaSegundosInformado);
                    deltaSemanaSegundos = novoTotalSegundos - atualSegundos;
                }

                const novoTotalFormatado = formatarSegundosParaHHMMSS(novoTotalSegundos);
                const novoAjusteSemanaSegundos = ajusteSemanaAtual + deltaSemanaSegundos;

                try {
                    await queryTx(
                        'UPDATE Usuario SET horas = ?, ajuste_horas_semana_segundos = ? WHERE Id = ?',
                        [novoTotalFormatado, novoAjusteSemanaSegundos, idUsuarioLimpo]
                    );
                } catch (upColErr) {
                    if (upColErr.code !== 'ER_BAD_FIELD_ERROR') throw upColErr;
                    await queryTx(
                        'UPDATE Usuario SET horas = ? WHERE Id = ?',
                        [novoTotalFormatado, idUsuarioLimpo]
                    );
                }

                return {
                    encontrado: true,
                    novoTotalFormatado,
                    deltaSemanaSegundos,
                };
            });

            if (!outcome.encontrado) {
                return res.status(404).json({ message: 'Membro não encontrado.' });
            }

            registrarAuditoriaAdmin(
                admin,
                'AJUSTAR_HORAS',
                `usuarioId=${idUsuarioLimpo}, modo=${modo}, horas=${horaNormalizada}, novoTotal=${outcome.novoTotalFormatado}, deltaSemanaSeg=${outcome.deltaSemanaSegundos}`
            );

            return res.json({
                message:
                    modo === 'somar'
                        ? `Adicionado +${horaNormalizada} ao total de horas e às horas da semana do membro.`
                        : `Total de horas do membro definido para ${outcome.novoTotalFormatado} (semana atualizada).`,
            });
        } catch (txErr) {
            console.error('Erro na transação ao ajustar horas:', txErr);
            return res.status(500).json({ message: 'Erro ao ajustar horas do membro.' });
        }
    }, { usuarioIdEhAlvo: true });
});

app.post('/admin/zerar-horas', adminLimiter, (req, res) => {
    const { usuarioId } = req.body || {};

    autenticarAdmin(req.body, async (authErr, admin) => {
        if (authErr) {
            return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        }
        if (!admin) {
            return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });
        }

        const idLimpo = usuarioId ? parseIdPositivo(usuarioId) : null;
        if (usuarioId && !idLimpo) {
            return res.status(400).json({ message: 'ID de membro inválido.' });
        }

        try {
            const outcome = await executarEmTransacao(async (queryTx) => {
                const sqlUpComAjuste = idLimpo
                    ? "UPDATE Usuario SET horas = '00:00:00', ajuste_horas_semana_segundos = 0, ultimo_reset_horas_em = NOW() WHERE Id = ?"
                    : "UPDATE Usuario SET horas = '00:00:00', ajuste_horas_semana_segundos = 0, ultimo_reset_horas_em = NOW()";
                const sqlUpSemAjuste = idLimpo
                    ? "UPDATE Usuario SET horas = '00:00:00', ultimo_reset_horas_em = NOW() WHERE Id = ?"
                    : "UPDATE Usuario SET horas = '00:00:00', ultimo_reset_horas_em = NOW()";
                const paramsUp = idLimpo ? [idLimpo] : [];

                let upRes;
                try {
                    upRes = await queryTx(sqlUpComAjuste, paramsUp);
                } catch (colErr) {
                    if (colErr.code !== 'ER_BAD_FIELD_ERROR') throw colErr;
                    upRes = await queryTx(sqlUpSemAjuste, paramsUp);
                }

                if (idLimpo && (!upRes || upRes.affectedRows === 0)) {
                    return { encontrado: false, removidos: 0 };
                }

                const sqlLimpeza = idLimpo
                    ? 'DELETE FROM Horarios WHERE IdUsuario = ? AND Entrada < DATE_SUB(NOW(), INTERVAL 15 DAY)'
                    : 'DELETE FROM Horarios WHERE Entrada < DATE_SUB(NOW(), INTERVAL 15 DAY)';
                const paramsLimpeza = idLimpo ? [idLimpo] : [];

                const delRes = await queryTx(sqlLimpeza, paramsLimpeza);
                return { encontrado: true, removidos: delRes?.affectedRows || 0 };
            });

            if (!outcome.encontrado) {
                return res.status(404).json({ message: 'Membro não encontrado.' });
            }

            registrarAuditoriaAdmin(
                admin,
                'ZERAR_HORAS',
                `alvo=${idLimpo ? `usuarioId=${idLimpo}` : 'TODOS'}, removidos15d=${outcome.removidos}`
            );

            return res.json({
                message: idLimpo
                    ? `Horas do membro zeradas e ${outcome.removidos} registro(s) com mais de 15 dias removido(s) no banco.`
                    : `Horas de todos os membros zeradas e ${outcome.removidos} registro(s) com mais de 15 dias removido(s) no banco.`,
            });
        } catch (txErr) {
            console.error('Erro na transação ao zerar horas manualmente:', txErr);
            return res.status(500).json({ message: 'Erro ao zerar horas no banco de dados.' });
        }
    }, { usuarioIdEhAlvo: true });
});

app.post('/admin/configurar-semana', adminLimiter, (req, res) => {
    const { semanaInicio, metaHoras, motivo } = req.body || {};
    const metasPermitidas = [0, 1, 2, 3, 4];
    const metaNumero = Number(metaHoras);

    if (!semanaInicio || !/^\d{4}-\d{2}-\d{2}$/.test(String(semanaInicio))) {
        return res.status(400).json({ message: 'Informe a data de início da semana (segunda-feira) no formato YYYY-MM-DD.' });
    }

    if (!metasPermitidas.includes(metaNumero)) {
        return res.status(400).json({ message: 'A meta semanal deve ser 0, 1, 2, 3 ou 4 horas.' });
    }

    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

        const sql = `
            INSERT INTO SemanasMeta (semana_inicio, meta_horas, motivo)
            VALUES (?, ?, ?)
            ON DUPLICATE KEY UPDATE meta_horas = VALUES(meta_horas), motivo = VALUES(motivo)
        `;

        db.query(sql, [semanaInicio, metaNumero, motivo ? String(motivo).trim() : null], (err) => {
            if (err) {
                console.error('Erro ao configurar meta semanal:', err);
                return res.status(500).json({ message: 'Erro ao salvar configuração da semana.' });
            }
            registrarAuditoriaAdmin(admin, 'CONFIGURAR_SEMANA', `semanaInicio=${semanaInicio}, metaHoras=${metaNumero}`);
            return res.json({
                message: `Meta da semana (${semanaInicio}) definida para ${metaNumero}h.`,
            });
        });
    });
});

app.post('/admin/ferias', adminLimiter, (req, res) => {
    const { usuarioId, dataInicio, dataFim, descricao } = req.body || {};

    if (!dataInicio || !dataFim || !/^\d{4}-\d{2}-\d{2}$/.test(dataInicio) || !/^\d{4}-\d{2}-\d{2}$/.test(dataFim)) {
        return res.status(400).json({ message: 'Informe dataInicio e dataFim válidas (YYYY-MM-DD).' });
    }

    if (dataFim < dataInicio) {
        return res.status(400).json({ message: 'A data final não pode ser anterior à data inicial.' });
    }

    const idUsuarioLimpo = usuarioId ? parseIdPositivo(usuarioId) : null;
    if (usuarioId && !idUsuarioLimpo) {
        return res.status(400).json({ message: 'ID de membro inválido para férias.' });
    }

    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

        const sql = 'INSERT INTO PeriodosFerias (IdUsuario, data_inicio, data_fim, descricao) VALUES (?, ?, ?, ?)';

        db.query(
            sql,
            [idUsuarioLimpo, dataInicio, dataFim, descricao ? String(descricao).trim() : 'Férias'],
            (err) => {
                if (err) {
                    console.error('Erro ao cadastrar período de férias:', err);
                    return res.status(500).json({ message: 'Erro ao cadastrar período de férias.' });
                }
                registrarAuditoriaAdmin(
                    admin,
                    'CADASTRAR_FERIAS',
                    `alvo=${idUsuarioLimpo ? `usuarioId=${idUsuarioLimpo}` : 'COLETIVO'}, periodo=${dataInicio}..${dataFim}`
                );
                return res.json({
                    message: idUsuarioLimpo
                        ? `Férias individuais cadastradas de ${dataInicio} até ${dataFim}.`
                        : `Férias coletivas cadastradas de ${dataInicio} até ${dataFim}.`,
                });
            }
        );
    }, { usuarioIdEhAlvo: true });
});

app.post('/admin/listar-configuracoes', adminLimiter, (req, res) => {
    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

        db.query('SELECT * FROM SemanasMeta ORDER BY semana_inicio DESC LIMIT 12', (errS, semanas) => {
            if (errS) return res.status(500).json({ message: 'Erro ao listar semanas configuradas.' });

            const sqlFerias = `
                SELECT pf.*, u.Nome AS NomeUsuario
                FROM PeriodosFerias pf
                LEFT JOIN Usuario u ON u.Id = pf.IdUsuario
                ORDER BY pf.data_inicio DESC
                LIMIT 20
            `;
            db.query(sqlFerias, (errF, ferias) => {
                if (errF) return res.status(500).json({ message: 'Erro ao listar períodos de férias.' });
                obterConfigExpediente((_, expediente) => {
                    return res.json({
                        semanas: semanas || [],
                        ferias: ferias || [],
                        expediente,
                    });
                });
            });
        });
    });
});

app.post('/admin/remover-ferias', adminLimiter, (req, res) => {
    const { feriasId } = req.body || {};
    const idFeriasLimpo = parseIdPositivo(feriasId);

    if (!idFeriasLimpo) {
        return res.status(400).json({ message: 'Informe um ID válido do período de férias.' });
    }

    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

        db.query('DELETE FROM PeriodosFerias WHERE Id = ?', [idFeriasLimpo], (err) => {
            if (err) return res.status(500).json({ message: 'Erro ao remover período de férias.' });
            registrarAuditoriaAdmin(admin, 'REMOVER_FERIAS', `feriasId=${idFeriasLimpo}`);
            return res.json({ message: 'Período de férias removido com sucesso.' });
        });
    });
});

app.post('/admin/usuarios/listar', adminLimiter, (req, res) => {
    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

        const sql = `
            SELECT Id, Nome, Email, Cargo, Departamento, horas, esta_na_sede, isAdmin, primeiro_login
            FROM Usuario
            ORDER BY Nome ASC
        `;
        db.query(sql, (err, rows) => {
            if (err) {
                console.error('Erro ao listar usuários:', err);
                return res.status(500).json({ message: 'Erro ao buscar usuários.' });
            }
            const usuariosFormatados = (rows || []).map((row) => ({
                ...row,
                Departamento: row.Departamento || DEPARTAMENTO_PADRAO,
            }));
            return res.json({ usuarios: usuariosFormatados });
        });
    });
});

app.post('/admin/usuarios/criar', adminLimiter, (req, res) => {
    const { nome, email, cargo, senha, isAdmin = 0, primeiroLogin = 1 } = req.body || {};

    const nomeLimpo = String(nome || '').trim();
    const emailLimpo = normalizarEmail(email);
    const cargoLimpo = String(cargo || '').trim();
    const departamentoLimpo = normalizarDepartamento(req.body);
    const senhaTexto = String(senha || '123456').trim();

    if (!nomeLimpo || !emailLimpo || !cargoLimpo) {
        return res.status(400).json({ message: 'Preencha Nome, E-mail e Cargo.' });
    }

    if (senhaTexto.length < 6) {
        return res.status(400).json({ message: 'A senha inicial deve ter pelo menos 6 caracteres.' });
    }

    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

        db.query(
            'SELECT Id FROM Usuario WHERE LOWER(TRIM(Email)) = ? LIMIT 1',
            [emailLimpo],
            (chkErr, existing) => {
                if (chkErr) return res.status(500).json({ message: 'Erro ao verificar e-mail duplicado.' });
                if (existing && existing.length > 0) {
                    return res.status(409).json({ message: 'Já existe um usuário cadastrado com este e-mail.' });
                }

                const senhaHash = bcrypt.hashSync(senhaTexto, 10);
                const adminFlag = Number(isAdmin) === 1 ? 1 : 0;
                const primeiroLoginFlag = Number(primeiroLogin) === 1 ? 1 : 0;

                const sqlInsert = `
                    INSERT INTO Usuario (Nome, Email, Cargo, Departamento, Senha, horas, esta_na_sede, isAdmin, primeiro_login)
                    VALUES (?, ?, ?, ?, ?, '00:00:00', 0, ?, ?)
                `;

                db.query(
                    sqlInsert,
                    [nomeLimpo, emailLimpo, cargoLimpo, departamentoLimpo, senhaHash, adminFlag, primeiroLoginFlag],
                    (insErr, result) => {
                        if (insErr) {
                            console.error('Erro ao criar usuário:', insErr);
                            return res.status(500).json({ message: 'Erro ao cadastrar usuário.' });
                        }
                        registrarAuditoriaAdmin(
                            admin,
                            'CRIAR_USUARIO',
                            `novoId=${result.insertId}, email=${emailLimpo}, departamento=${departamentoLimpo}, isAdmin=${adminFlag}`
                        );
                        return res.status(201).json({
                            message: `Usuário "${nomeLimpo}" cadastrado com sucesso.`,
                            id: result.insertId,
                            Departamento: departamentoLimpo,
                        });
                    }
                );
            }
        );
    });
});

app.post('/admin/usuarios/editar', adminLimiter, (req, res) => {
    const { usuarioId, nome, email, cargo, senha, isAdmin, primeiroLogin } = req.body || {};

    const idLimpo = parseIdPositivo(usuarioId);
    const nomeLimpo = String(nome || '').trim();
    const emailLimpo = normalizarEmail(email);
    const cargoLimpo = String(cargo || '').trim();
    const departamentoLimpo = normalizarDepartamento(req.body);

    if (!idLimpo || !nomeLimpo || !emailLimpo || !cargoLimpo) {
        return res.status(400).json({ message: 'Informe usuarioId, Nome, E-mail e Cargo válidos.' });
    }

    autenticarAdmin(req.body, (authErr, admin) => {
        if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

        db.query(
            'SELECT Id FROM Usuario WHERE LOWER(TRIM(Email)) = ? AND Id <> ? LIMIT 1',
            [emailLimpo, idLimpo],
            (chkErr, dup) => {
                if (chkErr) return res.status(500).json({ message: 'Erro ao validar e-mail do usuário.' });
                if (dup && dup.length > 0) {
                    return res.status(409).json({ message: 'Este e-mail já está em uso por outro usuário.' });
                }

                const adminFlag = Number(isAdmin) === 1 ? 1 : 0;
                const primeiroLoginFlag = Number(primeiroLogin) === 1 ? 1 : 0;

                let sqlUpdate = `
                    UPDATE Usuario
                    SET Nome = ?, Email = ?, Cargo = ?, Departamento = ?, isAdmin = ?, primeiro_login = ?
                    WHERE Id = ?
                `;
                let params = [nomeLimpo, emailLimpo, cargoLimpo, departamentoLimpo, adminFlag, primeiroLoginFlag, idLimpo];

                if (senha && String(senha).trim().length > 0) {
                    const senhaTexto = String(senha).trim();
                    if (senhaTexto.length < 6) {
                        return res.status(400).json({ message: 'A nova senha deve ter pelo menos 6 caracteres.' });
                    }
                    const senhaHash = bcrypt.hashSync(senhaTexto, 10);
                    sqlUpdate = `
                        UPDATE Usuario
                        SET Nome = ?, Email = ?, Cargo = ?, Departamento = ?, Senha = ?, isAdmin = ?, primeiro_login = ?
                        WHERE Id = ?
                    `;
                    params = [nomeLimpo, emailLimpo, cargoLimpo, departamentoLimpo, senhaHash, adminFlag, primeiroLoginFlag, idLimpo];
                }

                db.query(sqlUpdate, params, (upErr, result) => {
                    if (upErr) {
                        console.error('Erro ao editar usuário:', upErr);
                        return res.status(500).json({ message: 'Erro ao atualizar dados do usuário.' });
                    }
                    if (!result || result.affectedRows === 0) {
                        return res.status(404).json({ message: 'Usuário não encontrado.' });
                    }
                    registrarAuditoriaAdmin(
                        admin,
                        'EDITAR_USUARIO',
                        `usuarioId=${idLimpo}, email=${emailLimpo}, departamento=${departamentoLimpo}, isAdmin=${adminFlag}, senhaAlterada=${Boolean(senha && String(senha).trim())}`
                    );
                    return res.json({ message: `Dados de "${nomeLimpo}" atualizados com sucesso.` });
                });
            }
        );
    }, { usuarioIdEhAlvo: true });
});

app.post('/admin/usuarios/excluir', adminLimiter, (req, res) => {
    const { usuarioId } = req.body || {};
    const idLimpo = parseIdPositivo(usuarioId);

    if (!idLimpo) {
        return res.status(400).json({ message: 'Informe um ID válido do usuário para exclusão.' });
    }

    autenticarAdmin(req.body, async (authErr, admin) => {
        if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

        if (Number(admin.Id) === idLimpo) {
            return res.status(400).json({ message: 'Você não pode excluir o próprio usuário administrador em uso.' });
        }

        try {
            const outcome = await executarEmTransacao(async (queryTx) => {
                const rows = await queryTx('SELECT Id, Nome, Email FROM Usuario WHERE Id = ? LIMIT 1', [idLimpo]);
                if (!rows || rows.length === 0) {
                    return { encontrado: false };
                }

                const alvo = rows[0];
                await queryTx('DELETE FROM Horarios WHERE IdUsuario = ?', [idLimpo]);
                await queryTx('DELETE FROM PeriodosFerias WHERE IdUsuario = ?', [idLimpo]);
                const delRes = await queryTx('DELETE FROM Usuario WHERE Id = ?', [idLimpo]);

                return { encontrado: Boolean(delRes && delRes.affectedRows > 0), alvo };
            });

            if (!outcome.encontrado) {
                return res.status(404).json({ message: 'Usuário não encontrado.' });
            }

            registrarAuditoriaAdmin(
                admin,
                'EXCLUIR_USUARIO',
                `usuarioId=${idLimpo}, nome=${outcome.alvo.Nome}, email=${outcome.alvo.Email}`
            );

            return res.json({ message: `Usuário "${outcome.alvo.Nome}" excluído com sucesso.` });
        } catch (txErr) {
            console.error('Erro na transação ao excluir usuário:', txErr);
            return res.status(500).json({ message: 'Erro ao excluir usuário e seus registros vinculados.' });
        }
    }, { usuarioIdEhAlvo: true });
});

// ============================================================================
// 7. STARTUP, INTERVALOS PERIÓDICOS E ENCERRAMENTO GRACIOSO
// ============================================================================

const server = app.listen(PORT, () => {
    console.log(`Servidor Meteoro rodando na porta ${PORT}...`);
    limparLogsAntigos();
});

const intervaloLimpezaLogs = setInterval(() => {
    limparLogsAntigos();
}, 60 * 60 * 1000);

function encerrarGraciosamente(sinal) {
    console.log(`Recebido ${sinal}. Encerrando servidor com segurança...`);
    clearInterval(intervaloLimpezaLogs);
    server.close(() => {
        db.end((err) => {
            if (err) {
                console.error('Erro ao encerrar pool MySQL:', err.code || err.message);
            }
            process.exit(0);
        });
    });
}

process.on('SIGTERM', () => encerrarGraciosamente('SIGTERM'));
process.on('SIGINT', () => encerrarGraciosamente('SIGINT'));