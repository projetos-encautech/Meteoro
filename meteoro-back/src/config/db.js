const mysql = require('mysql2');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { DB_CONFIG } = require('./env');
const { normalizarEmail, parseIdPositivo } = require('../utils/formatters');

const db = mysql.createPool({
    host: DB_CONFIG.host,
    port: DB_CONFIG.port,
    user: DB_CONFIG.user,
    password: DB_CONFIG.password,
    database: DB_CONFIG.database,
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

function chavePorIpEIdentificador(req, extra = '') {
    const ip = ipKeyGenerator(req);
    const identificador = extra ? String(extra).trim().toLowerCase() : '';
    return identificador ? `${ip}:${identificador}` : ip;
}

const limiters = {
    emailLimiter: rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 5,
        keyGenerator: (req) => chavePorIpEIdentificador(req, normalizarEmail(req.body?.email)),
        standardHeaders: true,
        legacyHeaders: false,
        message: { message: 'Muitas solicitações de código para este e-mail. Aguarde 15 minutos e tente novamente.' },
    }),

    loginLimiter: rateLimit({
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
    }),

    pontoLimiter: rateLimit({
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
    }),

    adminLimiter: rateLimit({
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
    }),

    logsLimiter: rateLimit({
        windowMs: 1 * 60 * 1000,
        max: 180,
        keyGenerator: (req) =>
            chavePorIpEIdentificador(req, parseIdPositivo(req.body?.usuarioId) || ''),
        standardHeaders: true,
        legacyHeaders: false,
        message: { message: 'Limite de envio de logs atingido temporariamente.' },
    }),
};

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

module.exports = {
    db,
    limiters,
    estadoJobs,
    atualizarEstadoJob,
    executarEmTransacao,
};