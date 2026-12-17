const express = require('express');
const bcrypt = require('bcryptjs');
const { db, limiters, executarEmTransacao } = require('../config/db');
const {
    DEPARTAMENTO_PADRAO,
    SEDE_LAT_PADRAO,
    SEDE_LNG_PADRAO,
    RAIO_PERMITIDO_METROS_PADRAO,
} = require('../config/env');
const {
    parseIdPositivo,
    normalizarEmail,
    normalizarDepartamento,
    normalizarDiasSemana,
    normalizarHoraHHMM,
    horaHHMMParaMinutos,
    formatarResumoExpediente,
    estaDentroDoExpedienteConfigurado,
    normalizarCoordenada,
    normalizarRaioMetros,
    validarFormatoHoraHHMMSS,
    horaHHMMSSParaSegundos,
    formatarSegundosParaHHMMSS,
    calcularDiferencaHHMMSS,
    formatarDataBR,
    obterIntervaloSemanaBrasilia,
} = require('../utils/formatters');
const { autenticarAdmin, registrarAuditoriaAdmin, enviarEmailBrevo } = require('../utils/auth');
const { obterConfigExpediente } = require('../utils/weeklyHours');
const { limparLogsAntigos } = require('../jobs/scheduler');

let tabelasCatalogoProntas = false;

function queryProm(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, rows) => {
            if (err) return reject(err);
            resolve(rows);
        });
    });
}

async function garantirTabelasCargosEDepartamentos() {
    if (tabelasCatalogoProntas) return;

    await queryProm(`
        CREATE TABLE IF NOT EXISTS Cargos (
            Id INT AUTO_INCREMENT PRIMARY KEY,
            Nome VARCHAR(255) NOT NULL UNIQUE,
            CriadoEm TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryProm(`
        CREATE TABLE IF NOT EXISTS Departamentos (
            Id INT AUTO_INCREMENT PRIMARY KEY,
            Nome VARCHAR(255) NOT NULL UNIQUE,
            CriadoEm TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    const deptPadrao = DEPARTAMENTO_PADRAO || 'Geral';
    await queryProm(
        `INSERT IGNORE INTO Departamentos (Nome) VALUES (?)`,
        [deptPadrao]
    );

    const cargosExistentes = await queryProm(`
        SELECT DISTINCT TRIM(Cargo) AS Nome
        FROM Usuario
        WHERE Cargo IS NOT NULL AND TRIM(Cargo) <> ''
    `);

    for (const item of cargosExistentes || []) {
        if (item?.Nome) {
            await queryProm(
                `INSERT IGNORE INTO Cargos (Nome) VALUES (?)`,
                [String(item.Nome).trim()]
            );
        }
    }

    const deptosExistentes = await queryProm(`
        SELECT DISTINCT TRIM(Departamento) AS Nome
        FROM Usuario
        WHERE Departamento IS NOT NULL AND TRIM(Departamento) <> ''
    `);

    for (const item of deptosExistentes || []) {
        if (item?.Nome) {
            await queryProm(
                `INSERT IGNORE INTO Departamentos (Nome) VALUES (?)`,
                [String(item.Nome).trim()]
            );
        }
    }

    tabelasCatalogoProntas = true;
}

async function listarMembrosComEmail() {
    return new Promise((resolve, reject) => {
        db.query(
            `
            SELECT Id, Nome, Email
            FROM Usuario
            WHERE Email IS NOT NULL
              AND TRIM(Email) <> ''
            `,
            (err, rows) => {
                if (err) return reject(err);
                resolve(rows || []);
            }
        );
    });
}

async function notificarMetaSemanalConfigurada({ semanaInicio, metaHoras, motivo }) {
    const semanaBR = formatarDataBR(semanaInicio);
    const motivoTexto = motivo ? String(motivo).trim() : 'Não informado';
    const destinatarios = await listarMembrosComEmail();

    if (!destinatarios.length) {
        return { totalAlvos: 0, enviados: 0, falhas: 0 };
    }

    let enviados = 0;
    let falhas = 0;

    for (const membro of destinatarios) {
        try {
            await enviarEmailBrevo({
                toEmail: membro.Email.trim(),
                toName: membro.Nome,
                subject: `Atualização de Meta Semanal (${metaHoras}h - semana de ${semanaBR}) - Meteoro (Encautech)`,
                htmlContent: `
                    <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #222;">
                        <h2>Meta Semanal Atualizada - Meteoro</h2>
                        <p>Olá, <strong>${membro.Nome}</strong>.</p>
                        <p>A meta semanal da Encautech foi atualizada para a semana com início em <strong>${semanaBR}</strong>.</p>
                        <ul>
                            <li><strong>Início da semana:</strong> ${semanaBR}</li>
                            <li><strong>Nova meta semanal:</strong> ${metaHoras}h</li>
                            <li><strong>Motivo / Observação:</strong> ${motivoTexto}</li>
                        </ul>
                        <p>Fique atento aos prazos e registros de ponto no sistema Meteoro.</p>
                    </div>
                `,
            });
            enviados += 1;
        } catch (mailErr) {
            falhas += 1;
            console.error(
                `Erro ao enviar e-mail de meta semanal para ${membro.Email}:`,
                mailErr?.response?.data || mailErr?.message || mailErr
            );
        }
    }

    return {
        totalAlvos: destinatarios.length,
        enviados,
        falhas,
    };
}

async function notificarFeriasCadastradas({ usuarioId, dataInicio, dataFim, descricao }) {
    const periodoBR = `${formatarDataBR(dataInicio)} a ${formatarDataBR(dataFim)}`;
    const descricaoTexto = descricao || 'Férias';
    const ehColetiva = !usuarioId;

    const destinatarios = await new Promise((resolve, reject) => {
        if (ehColetiva) {
            listarMembrosComEmail().then(resolve).catch(reject);
        } else {
            db.query(
                `
                SELECT Id, Nome, Email
                FROM Usuario
                WHERE Id = ?
                  AND Email IS NOT NULL
                  AND TRIM(Email) <> ''
                LIMIT 1
                `,
                [usuarioId],
                (err, rows) => {
                    if (err) return reject(err);
                    resolve(rows || []);
                }
            );
        }
    });

    if (!destinatarios.length) {
        return { tipo: ehColetiva ? 'coletiva' : 'individual', totalAlvos: 0, enviados: 0, falhas: 0 };
    }

    let enviados = 0;
    let falhas = 0;

    for (const membro of destinatarios) {
        const assunto = ehColetiva
            ? `Férias Coletivas Cadastradas (${periodoBR}) - Meteoro (Encautech)`
            : `Férias Individuais Cadastradas (${periodoBR}) - Meteoro (Encautech)`;

        const introducao = ehColetiva
            ? 'Foi cadastrado um período de <strong>férias coletivas</strong> para todos os membros da Encautech.'
            : 'Foi cadastrado um período de <strong>férias individuais</strong> para você na Encautech.';

        try {
            await enviarEmailBrevo({
                toEmail: membro.Email.trim(),
                toName: membro.Nome,
                subject: assunto,
                htmlContent: `
                    <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #222;">
                        <h2>${ehColetiva ? 'Férias Coletivas' : 'Férias Individuais'} - Meteoro</h2>
                        <p>Olá, <strong>${membro.Nome}</strong>.</p>
                        <p>${introducao}</p>
                        <ul>
                            <li><strong>Período:</strong> ${periodoBR}</li>
                            <li><strong>Meta durante o período:</strong> 0h</li>
                            <li><strong>Descrição:</strong> ${descricaoTexto}</li>
                        </ul>
                        <p>Durante o período informado, a meta semanal fica definida como 0h.</p>
                    </div>
                `,
            });
            enviados += 1;
        } catch (mailErr) {
            falhas += 1;
            console.error(
                `Erro ao enviar e-mail de férias (${ehColetiva ? 'coletiva' : 'individual'}) para ${membro.Email}:`,
                mailErr?.response?.data || mailErr?.message || mailErr
            );
        }
    }

    return {
        tipo: ehColetiva ? 'coletiva' : 'individual',
        totalAlvos: destinatarios.length,
        enviados,
        falhas,
    };
}

function criarRotasAdmin() {
    const router = express.Router();
    const { adminLimiter } = limiters;

    router.post('/admin/logs/listar', adminLimiter, (req, res) => {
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

    router.post('/admin/logs/limpar-antigos', adminLimiter, (req, res) => {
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

    router.post('/admin/config-minimo-ponto', adminLimiter, (req, res) => {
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

    router.post('/admin/config-funcionamento', adminLimiter, (req, res) => {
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

    router.post('/admin/locais/listar', adminLimiter, (req, res) => {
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

    router.post('/admin/locais/criar', adminLimiter, (req, res) => {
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

    router.post('/admin/locais/editar', adminLimiter, (req, res) => {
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

    router.post('/admin/locais/excluir', adminLimiter, (req, res) => {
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

    router.post('/admin/resumo-dia', adminLimiter, (req, res) => {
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

    router.post('/admin/fechar-ponto', adminLimiter, (req, res) => {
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

    router.post('/admin/ajustar-horas', adminLimiter, (req, res) => {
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

    router.post('/admin/zerar-horas', adminLimiter, (req, res) => {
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

    router.post('/admin/configurar-semana', adminLimiter, (req, res) => {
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

            const motivoLimpo = motivo ? String(motivo).trim() : null;
            const sql = `
                INSERT INTO SemanasMeta (semana_inicio, meta_horas, motivo)
                VALUES (?, ?, ?)
                ON DUPLICATE KEY UPDATE meta_horas = VALUES(meta_horas), motivo = VALUES(motivo)
            `;

            db.query(sql, [semanaInicio, metaNumero, motivoLimpo], async (err) => {
                if (err) {
                    console.error('Erro ao configurar meta semanal:', err);
                    return res.status(500).json({ message: 'Erro ao salvar configuração da semana.' });
                }

                registrarAuditoriaAdmin(
                    admin,
                    'CONFIGURAR_SEMANA',
                    `semanaInicio=${semanaInicio}, metaHoras=${metaNumero}`
                );

                const notificacao = await notificarMetaSemanalConfigurada({
                    semanaInicio,
                    metaHoras: metaNumero,
                    motivo: motivoLimpo,
                });

                const semanaBR = formatarDataBR(semanaInicio);

                return res.json({
                    message: `Meta da semana (${semanaBR}) definida para ${metaNumero}h. E-mails enviados: ${notificacao.enviados}/${notificacao.totalAlvos}.`,
                    notificacao,
                });
            });
        });
    });

    router.post('/admin/remover-semana', adminLimiter, (req, res) => {
        const { semanaInicio } = req.body || {};
        const semanaTexto = String(semanaInicio || '').slice(0, 10);

        if (!/^\d{4}-\d{2}-\d{2}$/.test(semanaTexto)) {
            return res.status(400).json({ message: 'Informe uma data válida de início da semana (YYYY-MM-DD).' });
        }

        autenticarAdmin(req.body, (authErr, admin) => {
            if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
            if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

            db.query('DELETE FROM SemanasMeta WHERE DATE(semana_inicio) = ?', [semanaTexto], (err, result) => {
                if (err) {
                    console.error('Erro ao remover semana configurada:', err);
                    return res.status(500).json({ message: 'Erro ao remover configuração da semana.' });
                }
                if (!result || result.affectedRows === 0) {
                    return res.status(404).json({ message: 'Configuração de semana não encontrada.' });
                }
                registrarAuditoriaAdmin(admin, 'REMOVER_SEMANA', `semanaInicio=${semanaTexto}`);
                return res.json({ message: `Configuração da semana (${formatarDataBR(semanaTexto)}) removida com sucesso.` });
            });
        });
    });

    router.post('/admin/ferias', adminLimiter, (req, res) => {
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

            const descricaoLimpa = descricao ? String(descricao).trim() : 'Férias';
            const sql = 'INSERT INTO PeriodosFerias (IdUsuario, data_inicio, data_fim, descricao) VALUES (?, ?, ?, ?)';

            db.query(
                sql,
                [idUsuarioLimpo, dataInicio, dataFim, descricaoLimpa],
                async (err) => {
                    if (err) {
                        console.error('Erro ao cadastrar período de férias:', err);
                        return res.status(500).json({ message: 'Erro ao cadastrar período de férias.' });
                    }

                    registrarAuditoriaAdmin(
                        admin,
                        'CADASTRAR_FERIAS',
                        `alvo=${idUsuarioLimpo ? `usuarioId=${idUsuarioLimpo}` : 'COLETIVO'}, periodo=${dataInicio}..${dataFim}`
                    );

                    const notificacao = await notificarFeriasCadastradas({
                        usuarioId: idUsuarioLimpo,
                        dataInicio,
                        dataFim,
                        descricao: descricaoLimpa,
                    });

                    const dataInicioBR = formatarDataBR(dataInicio);
                    const dataFimBR = formatarDataBR(dataFim);

                    return res.json({
                        message: idUsuarioLimpo
                            ? `Férias individuais cadastradas de ${dataInicioBR} até ${dataFimBR}. E-mails enviados: ${notificacao.enviados}/${notificacao.totalAlvos}.`
                            : `Férias coletivas cadastradas de ${dataInicioBR} até ${dataFimBR}. E-mails enviados: ${notificacao.enviados}/${notificacao.totalAlvos}.`,
                        notificacao,
                    });
                }
            );
        }, { usuarioIdEhAlvo: true });
    });

    router.post('/admin/listar-configuracoes', adminLimiter, (req, res) => {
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

    router.post('/admin/remover-ferias', adminLimiter, (req, res) => {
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

    router.post('/admin/cargos/listar', adminLimiter, (req, res) => {
        autenticarAdmin(req.body, async (authErr, admin) => {
            if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
            if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

            try {
                await garantirTabelasCargosEDepartamentos();
                const cargos = await queryProm('SELECT Id, Nome FROM Cargos ORDER BY Nome ASC');
                return res.json({ cargos: cargos || [] });
            } catch (err) {
                console.error('Erro ao listar cargos:', err);
                return res.status(500).json({ message: 'Erro ao buscar cargos cadastrados.' });
            }
        });
    });

    router.post('/admin/cargos/criar', adminLimiter, (req, res) => {
        const nomeLimpo = String(req.body?.nome || '').trim();
        if (!nomeLimpo) {
            return res.status(400).json({ message: 'Informe o nome do cargo.' });
        }

        autenticarAdmin(req.body, async (authErr, admin) => {
            if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
            if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

            try {
                await garantirTabelasCargosEDepartamentos();
                const duplicado = await queryProm(
                    'SELECT Id FROM Cargos WHERE LOWER(TRIM(Nome)) = LOWER(?) LIMIT 1',
                    [nomeLimpo]
                );
                if (duplicado && duplicado.length > 0) {
                    return res.status(409).json({ message: 'Já existe um cargo cadastrado com este nome.' });
                }

                const result = await queryProm('INSERT INTO Cargos (Nome) VALUES (?)', [nomeLimpo]);
                registrarAuditoriaAdmin(admin, 'CRIAR_CARGO', `id=${result.insertId}, nome=${nomeLimpo}`);
                return res.status(201).json({
                    message: `Cargo "${nomeLimpo}" cadastrado com sucesso.`,
                    id: result.insertId,
                });
            } catch (err) {
                console.error('Erro ao criar cargo:', err);
                return res.status(500).json({ message: 'Erro ao cadastrar cargo.' });
            }
        });
    });

    router.post('/admin/cargos/editar', adminLimiter, (req, res) => {
        const idLimpo = parseIdPositivo(req.body?.cargoId);
        const nomeLimpo = String(req.body?.nome || '').trim();

        if (!idLimpo || !nomeLimpo) {
            return res.status(400).json({ message: 'Informe um ID válido e o novo nome do cargo.' });
        }

        autenticarAdmin(req.body, async (authErr, admin) => {
            if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
            if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

            try {
                await garantirTabelasCargosEDepartamentos();
                const atualRows = await queryProm('SELECT Id, Nome FROM Cargos WHERE Id = ? LIMIT 1', [idLimpo]);
                if (!atualRows || atualRows.length === 0) {
                    return res.status(404).json({ message: 'Cargo não encontrado.' });
                }

                const nomeAntigo = atualRows[0].Nome;
                const duplicado = await queryProm(
                    'SELECT Id FROM Cargos WHERE LOWER(TRIM(Nome)) = LOWER(?) AND Id <> ? LIMIT 1',
                    [nomeLimpo, idLimpo]
                );
                if (duplicado && duplicado.length > 0) {
                    return res.status(409).json({ message: 'Já existe outro cargo com este nome.' });
                }

                await queryProm('UPDATE Cargos SET Nome = ? WHERE Id = ?', [nomeLimpo, idLimpo]);
                await queryProm(
                    'UPDATE Usuario SET Cargo = ? WHERE LOWER(TRIM(Cargo)) = LOWER(?)',
                    [nomeLimpo, nomeAntigo]
                );

                registrarAuditoriaAdmin(admin, 'EDITAR_CARGO', `id=${idLimpo}, de=${nomeAntigo}, para=${nomeLimpo}`);
                return res.json({ message: `Cargo atualizado para "${nomeLimpo}".` });
            } catch (err) {
                console.error('Erro ao editar cargo:', err);
                return res.status(500).json({ message: 'Erro ao atualizar cargo.' });
            }
        });
    });

    router.post('/admin/cargos/excluir', adminLimiter, (req, res) => {
        const idLimpo = parseIdPositivo(req.body?.cargoId);
        if (!idLimpo) {
            return res.status(400).json({ message: 'Informe um ID válido do cargo para exclusão.' });
        }

        autenticarAdmin(req.body, async (authErr, admin) => {
            if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
            if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

            try {
                await garantirTabelasCargosEDepartamentos();
                const rows = await queryProm('SELECT Id, Nome FROM Cargos WHERE Id = ? LIMIT 1', [idLimpo]);
                if (!rows || rows.length === 0) {
                    return res.status(404).json({ message: 'Cargo não encontrado.' });
                }

                const nomeCargo = rows[0].Nome;
                const emUso = await queryProm(
                    'SELECT COUNT(*) AS total FROM Usuario WHERE LOWER(TRIM(Cargo)) = LOWER(?)',
                    [nomeCargo]
                );
                if (Number(emUso?.[0]?.total || 0) > 0) {
                    return res.status(409).json({
                        message: `Não é possível excluir o cargo "${nomeCargo}" pois há usuários vinculados a ele.`,
                    });
                }

                await queryProm('DELETE FROM Cargos WHERE Id = ?', [idLimpo]);
                registrarAuditoriaAdmin(admin, 'EXCLUIR_CARGO', `id=${idLimpo}, nome=${nomeCargo}`);
                return res.json({ message: `Cargo "${nomeCargo}" removido com sucesso.` });
            } catch (err) {
                console.error('Erro ao excluir cargo:', err);
                return res.status(500).json({ message: 'Erro ao excluir cargo.' });
            }
        });
    });

    router.post('/admin/departamentos/listar', adminLimiter, (req, res) => {
        autenticarAdmin(req.body, async (authErr, admin) => {
            if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
            if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

            try {
                await garantirTabelasCargosEDepartamentos();
                const departamentos = await queryProm('SELECT Id, Nome FROM Departamentos ORDER BY Nome ASC');
                return res.json({ departamentos: departamentos || [] });
            } catch (err) {
                console.error('Erro ao listar departamentos:', err);
                return res.status(500).json({ message: 'Erro ao buscar departamentos cadastrados.' });
            }
        });
    });

    router.post('/admin/departamentos/criar', adminLimiter, (req, res) => {
        const nomeLimpo = String(req.body?.nome || '').trim();
        if (!nomeLimpo) {
            return res.status(400).json({ message: 'Informe o nome do departamento.' });
        }

        autenticarAdmin(req.body, async (authErr, admin) => {
            if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
            if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

            try {
                await garantirTabelasCargosEDepartamentos();
                const duplicado = await queryProm(
                    'SELECT Id FROM Departamentos WHERE LOWER(TRIM(Nome)) = LOWER(?) LIMIT 1',
                    [nomeLimpo]
                );
                if (duplicado && duplicado.length > 0) {
                    return res.status(409).json({ message: 'Já existe um departamento cadastrado com este nome.' });
                }

                const result = await queryProm('INSERT INTO Departamentos (Nome) VALUES (?)', [nomeLimpo]);
                registrarAuditoriaAdmin(admin, 'CRIAR_DEPARTAMENTO', `id=${result.insertId}, nome=${nomeLimpo}`);
                return res.status(201).json({
                    message: `Departamento "${nomeLimpo}" cadastrado com sucesso.`,
                    id: result.insertId,
                });
            } catch (err) {
                console.error('Erro ao criar departamento:', err);
                return res.status(500).json({ message: 'Erro ao cadastrar departamento.' });
            }
        });
    });

    router.post('/admin/departamentos/editar', adminLimiter, (req, res) => {
        const idLimpo = parseIdPositivo(req.body?.departamentoId);
        const nomeLimpo = String(req.body?.nome || '').trim();

        if (!idLimpo || !nomeLimpo) {
            return res.status(400).json({ message: 'Informe um ID válido e o novo nome do departamento.' });
        }

        autenticarAdmin(req.body, async (authErr, admin) => {
            if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
            if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

            try {
                await garantirTabelasCargosEDepartamentos();
                const atualRows = await queryProm('SELECT Id, Nome FROM Departamentos WHERE Id = ? LIMIT 1', [idLimpo]);
                if (!atualRows || atualRows.length === 0) {
                    return res.status(404).json({ message: 'Departamento não encontrado.' });
                }

                const nomeAntigo = atualRows[0].Nome;
                const duplicado = await queryProm(
                    'SELECT Id FROM Departamentos WHERE LOWER(TRIM(Nome)) = LOWER(?) AND Id <> ? LIMIT 1',
                    [nomeLimpo, idLimpo]
                );
                if (duplicado && duplicado.length > 0) {
                    return res.status(409).json({ message: 'Já existe outro departamento com este nome.' });
                }

                await queryProm('UPDATE Departamentos SET Nome = ? WHERE Id = ?', [nomeLimpo, idLimpo]);
                await queryProm(
                    'UPDATE Usuario SET Departamento = ? WHERE LOWER(TRIM(Departamento)) = LOWER(?)',
                    [nomeLimpo, nomeAntigo]
                );

                registrarAuditoriaAdmin(admin, 'EDITAR_DEPARTAMENTO', `id=${idLimpo}, de=${nomeAntigo}, para=${nomeLimpo}`);
                return res.json({ message: `Departamento atualizado para "${nomeLimpo}".` });
            } catch (err) {
                console.error('Erro ao editar departamento:', err);
                return res.status(500).json({ message: 'Erro ao atualizar departamento.' });
            }
        });
    });

    router.post('/admin/departamentos/excluir', adminLimiter, (req, res) => {
        const idLimpo = parseIdPositivo(req.body?.departamentoId);
        if (!idLimpo) {
            return res.status(400).json({ message: 'Informe um ID válido do departamento para exclusão.' });
        }

        autenticarAdmin(req.body, async (authErr, admin) => {
            if (authErr) return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
            if (!admin) return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });

            try {
                await garantirTabelasCargosEDepartamentos();
                const rows = await queryProm('SELECT Id, Nome FROM Departamentos WHERE Id = ? LIMIT 1', [idLimpo]);
                if (!rows || rows.length === 0) {
                    return res.status(404).json({ message: 'Departamento não encontrado.' });
                }

                const nomeDepto = rows[0].Nome;
                const emUso = await queryProm(
                    'SELECT COUNT(*) AS total FROM Usuario WHERE LOWER(TRIM(Departamento)) = LOWER(?)',
                    [nomeDepto]
                );
                if (Number(emUso?.[0]?.total || 0) > 0) {
                    return res.status(409).json({
                        message: `Não é possível excluir o departamento "${nomeDepto}" pois há usuários vinculados a ele.`,
                    });
                }

                await queryProm('DELETE FROM Departamentos WHERE Id = ?', [idLimpo]);
                registrarAuditoriaAdmin(admin, 'EXCLUIR_DEPARTAMENTO', `id=${idLimpo}, nome=${nomeDepto}`);
                return res.json({ message: `Departamento "${nomeDepto}" removido com sucesso.` });
            } catch (err) {
                console.error('Erro ao excluir departamento:', err);
                return res.status(500).json({ message: 'Erro ao excluir departamento.' });
            }
        });
    });

    router.post('/admin/usuarios/listar', adminLimiter, (req, res) => {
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

    router.post('/admin/usuarios/criar', adminLimiter, (req, res) => {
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

    router.post('/admin/usuarios/editar', adminLimiter, (req, res) => {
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

    router.post('/admin/usuarios/excluir', adminLimiter, (req, res) => {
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

    return router;
}

module.exports = { criarRotasAdmin };