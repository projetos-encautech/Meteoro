const {
    FUSO_BRASILIA,
    DEPARTAMENTO_PADRAO,
    TEMPO_MINIMO_PONTO_MINUTOS_PADRAO,
    RAIO_PERMITIDO_METROS_PADRAO,
    ATRASO_EMAIL_ENCERRAMENTO_MINUTOS,
    EXPEDIENTE_PADRAO,
    NOMES_DIAS_SEMANA,
    MAPA_DIA_SEMANA_EN_PARA_NUM,
} = require('../config/env');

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

module.exports = {
    parseIdPositivo,
    normalizarEmail,
    normalizarDepartamento,
    normalizarMinutosMinimo,
    normalizarHoraHHMM,
    horaHHMMParaMinutos,
    normalizarDiasSemana,
    formatarResumoExpediente,
    parsearExpedienteValor,
    normalizarCoordenada,
    normalizarRaioMetros,
    calcularDistanciaMetros,
    avaliarLocalizacaoContraLocais,
    validarFormatoHoraHHMMSS,
    horaHHMMSSParaSegundos,
    formatarSegundosParaHHMMSS,
    calcularDiferencaSegundos,
    calcularDiferencaHHMMSS,
    obterAgoraBrasilia,
    estaDentroDoExpedienteConfigurado,
    jaPassouDoHorarioFimHoje,
    obterUltimoDiaFuncionamentoSemana,
    ehHorarioEnvioEncerramentoSemana,
    ehHorarioResetDomingo,
    formatarEntradaBrasilia,
    formatarDataBR,
    obterIntervaloSemanaBrasilia,
};