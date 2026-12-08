const bcrypt = require('bcryptjs');
const axios = require('axios');
const { db } = require('../config/db');
const { BREVO_CONFIG } = require('../config/env');
const { parseIdPositivo, normalizarEmail } = require('./formatters');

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
    if (!BREVO_CONFIG.apiKey) {
        throw new Error('BREVO_API_KEY não configurada no ambiente.');
    }

    await axios.post(
        'https://api.brevo.com/v3/smtp/email',
        {
            sender: {
                name: BREVO_CONFIG.senderName,
                email: BREVO_CONFIG.senderEmail,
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
                'api-key': BREVO_CONFIG.apiKey,
                'Content-Type': 'application/json',
            },
            timeout: 15000,
        }
    );
}

module.exports = {
    autenticarAdmin,
    registrarAuditoriaAdmin,
    enviarEmailBrevo,
};