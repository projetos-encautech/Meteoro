const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const axios = require('axios');
const rateLimit = require('express-rate-limit');

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    next();
});

const allowedOrigins = [
    'https://meteoro-3qa.pages.dev',
    'http://localhost:3000',
    'http://localhost:5173',
];

app.use(
    cors({
        origin: (origin, callback) => {
            if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }
            return callback(new Error('Origem não autorizada pelo CORS.'));
        },
    })
);

app.use(express.json({ limit: '50kb' }));

const emailLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 3,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Muitas solicitações de código. Aguarde 15 minutos e tente novamente.' },
});

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Muitas tentativas em sequência. Aguarde 15 minutos antes de tentar novamente.' },
});

const PORT = process.env.PORT || 8081;

const BREVO_API_KEY = process.env.BREVO_API_KEY;
const BREVO_SENDER_EMAIL = process.env.BREVO_SENDER_EMAIL || 'Diretoria.Projetos@encautech.com';
const BREVO_SENDER_NAME = process.env.BREVO_SENDER_NAME || 'Meteoro - Encautech';

const db = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 4000,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'meteoro',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    ssl: {
        minVersion: 'TLSv1.2',
        rejectUnauthorized: true
    }
});

db.on('error', (err) => {
    console.error('Erro no pool do banco de dados:', err.code || err.message, err);
});

db.query('SELECT 1', (err) => {
    if (err) {
        console.error('Erro ao conectar ao banco de dados:', err);
        return;
    }
    console.log('Conectado ao banco de dados com sucesso!');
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

// Horário comercial: Segunda a Sexta, 07:00 às 19:00 (America/Sao_Paulo)
function obterAgoraBrasilia() {
    const agoraUtc = new Date();
    const partes = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Sao_Paulo',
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
    const diaSemana = map.weekday;
    return { hora, diaSemana };
}

function dentroDoExpediente() {
    const { hora, diaSemana } = obterAgoraBrasilia();
    const diasUteis = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    if (!diasUteis.includes(diaSemana)) return false;
    return hora >= 7 && hora < 19;
}

function formatarEntradaBrasilia(dataEntrada) {
    try {
        return new Intl.DateTimeFormat('pt-BR', {
            timeZone: 'America/Sao_Paulo',
            dateStyle: 'short',
            timeStyle: 'short',
        }).format(new Date(dataEntrada));
    } catch {
        return String(dataEntrada);
    }
}

function autenticarAdmin(adminEmail, adminSenha, callback) {
    const emailLimpo = String(adminEmail || '').trim().toLowerCase();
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

let limpezaEmAndamento = false;

// Encerra pontos esquecidos abertos (dias anteriores ou após as 19h de Brasília) e envia 1 e-mail por registro
function limparPontosExpirados(callback) {
    if (limpezaEmAndamento) {
        if (callback) callback();
        return;
    }

    limpezaEmAndamento = true;

    const sqlBuscarExpirados = `
        SELECT h.Id AS HorarioId, h.Entrada, u.Id AS UsuarioId, u.Nome, u.Email
        FROM Horarios h
        INNER JOIN Usuario u ON u.Id = h.IdUsuario
        WHERE h.Saida IS NULL
          AND (
              DATE(CONVERT_TZ(h.Entrada, '+00:00', '-03:00')) < DATE(CONVERT_TZ(NOW(), '+00:00', '-03:00'))
              OR HOUR(CONVERT_TZ(NOW(), '+00:00', '-03:00')) >= 19
          )
    `;

    db.query(sqlBuscarExpirados, async (err, registros) => {
        if (err) {
            console.error('Erro ao buscar pontos expirados:', err.code || err.message);
            limpezaEmAndamento = false;
            if (callback) callback();
            return;
        }

        if (!registros || registros.length === 0) {
            limpezaEmAndamento = false;
            if (callback) callback();
            return;
        }

        for (const item of registros) {
            try {
                // Trava atômica: só prossegue se este registro ainda não foi encerrado/notificado
                const updateResult = await new Promise((resolve, reject) => {
                    const sqlFechar = `
                        UPDATE Horarios h
                        INNER JOIN Usuario u ON u.Id = h.IdUsuario
                        SET h.Saida = h.Entrada,
                            h.aviso_ponto_aberto_enviado = 1,
                            u.esta_na_sede = 0
                        WHERE h.Id = ?
                          AND h.Saida IS NULL
                          AND h.aviso_ponto_aberto_enviado = 0
                    `;
                    db.query(sqlFechar, [item.HorarioId], (upErr, resUp) => {
                        if (upErr) return reject(upErr);
                        resolve(resUp);
                    });
                });

                if (updateResult && updateResult.affectedRows > 0 && item.Email) {
                    const entradaFormatada = formatarEntradaBrasilia(item.Entrada);
                    await enviarEmailBrevo({
                        toEmail: item.Email,
                        toName: item.Nome,
                        subject: 'Aviso: Ponto eletrônico deixado em aberto - Meteoro (Encautech)',
                        htmlContent: `
                            <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #222;">
                                <h2>Ponto Eletrônico em Aberto - Meteoro</h2>
                                <p>Olá, <strong>${item.Nome}</strong>.</p>
                                <p>Identificamos que o seu ponto aberto em <strong>${entradaFormatada}</strong> não foi encerrado até o fim do expediente (segunda a sexta, das <strong>07:00 às 19:00</strong>).</p>
                                <p>Para evitar contagem indevida no ranking de horas e liberar o seu próximo acesso, o sistema encerrou esse registro automaticamente sem contabilizar horas.</p>
                                <p>Caso precise ajustar algum horário válido desse dia, entre em contato com a diretoria.</p>
                            </div>
                        `,
                    });
                    console.log(`Aviso de ponto aberto enviado via Brevo para ${item.Email}`);
                }
            } catch (procErr) {
                console.error(`Erro ao processar ponto expirado (${item.Email}):`, procErr.response?.data || procErr.message);
            }
        }

        limpezaEmAndamento = false;
        if (callback) callback();
    });
}

app.get('/health', (req, res) => {
    db.query('SELECT 1', (err) => {
        if (err) {
            console.error('Healthcheck falhou no banco:', err.code || err.message);
            return res.status(500).json({ status: 'error', db: 'disconnected' });
        }
        // Aproveita o pulso do UptimeRobot (a cada 5 min) para encerrar e notificar pontos esquecidos após 19h
        limparPontosExpirados();
        return res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
    });
});

app.post('/esqueci-senha', emailLimiter, (req, res) => {
    const { email } = req.body;
    if (!email) {
        return res.status(400).json({ message: 'Informe o e-mail.' });
    }

    const emailLimpo = String(email).trim().toLowerCase();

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

app.post('/redefinir-senha', authLimiter, (req, res) => {
    const { email, codigo, novaSenha } = req.body;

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

    const emailLimpo = String(email).trim().toLowerCase();
    const codigoLimpo = String(codigo).trim();

    db.query(
        'SELECT Id, reset_token, reset_expires FROM Usuario WHERE LOWER(TRIM(Email)) = ? LIMIT 1',
        [emailLimpo],
        (err, results) => {
            if (err) {
                console.error('Erro ao validar código:', err);
                return res.status(500).json({ message: 'Erro interno no servidor.' });
            }

            if (!results || results.length === 0) {
                return res.status(400).json({ message: 'Dados inválidos ou código expirado.' });
            }

            const usuario = results[0];
            const agora = new Date();
            const expirou = !usuario.reset_expires || new Date(usuario.reset_expires) < agora;

            if (!usuario.reset_token || usuario.reset_token !== codigoLimpo || expirou) {
                return res.status(400).json({ message: 'Código inválido ou expirado.' });
            }

            const novoHash = bcrypt.hashSync(senhaTexto, 10);

            db.query(
                'UPDATE Usuario SET Senha = ?, reset_token = NULL, reset_expires = NULL WHERE Id = ?',
                [novoHash, usuario.Id],
                (saveErr) => {
                    if (saveErr) {
                        console.error('Erro ao atualizar senha:', saveErr);
                        return res.status(500).json({ message: 'Erro ao salvar a nova senha.' });
                    }

                    return res.json({ message: 'Senha alterada com sucesso! Você já pode entrar.' });
                }
            );
        }
    );
});

app.post('/login', authLimiter, (req, res) => {
    const { email, senha } = req.body;
    const emailNormalizado = String(email || '').trim().toLowerCase();

    if (!emailNormalizado || !senha) {
        return res.json('Informações incorretas');
    }

    limparPontosExpirados(() => {
        const sql = 'SELECT Id, Email, Senha, esta_na_sede FROM Usuario WHERE LOWER(TRIM(Email)) = ? LIMIT 1';

        db.query(sql, [emailNormalizado], (err, data) => {
            if (err) return res.status(500).json({ message: 'Erro no Login', error: err });

            if (data.length > 0 && data[0].esta_na_sede == 1) {
                const senhaValida = bcrypt.compareSync(String(senha), String(data[0].Senha || ''));
                if (senhaValida) {
                    return res.json('Login Efetuado');
                }
            }
            return res.json('Informações incorretas');
        });
    });
});

app.post('/marcar-presenca', authLimiter, (req, res) => {
    const { email, senha } = req.body;
    const emailNormalizado = String(email || '').trim().toLowerCase();

    if (!emailNormalizado || !senha) {
        return res.json('Informações incorretas');
    }

    if (!dentroDoExpediente()) {
        return res.status(403).json({
            message: 'Registro de ponto permitido apenas de segunda a sexta, das 07:00 às 19:00.',
        });
    }

    limparPontosExpirados(() => {
        const sqlInsert = 'INSERT INTO Horarios (IdUsuario, Entrada) VALUES (?, NOW())';
        const sqlUpdatePresente = 'UPDATE Usuario SET esta_na_sede = 1 WHERE Id = ?';
        const sqlSelectUser = 'SELECT Id, Senha, esta_na_sede, horas FROM Usuario WHERE LOWER(TRIM(Email)) = ? LIMIT 1';

        db.query(sqlSelectUser, [emailNormalizado], (err, data) => {
            if (err) {
                return res.status(500).json({ message: 'Erro no Login', error: err });
            }

            if (data.length > 0) {
                const senhaValida = bcrypt.compareSync(String(senha), String(data[0].Senha || ''));

                if (senhaValida && data[0].esta_na_sede != 1) {
                    const usuarioSeguro = [{
                        Id: data[0].Id,
                        esta_na_sede: data[0].esta_na_sede,
                        horas: data[0].horas
                    }];

                    db.query(sqlUpdatePresente, [data[0].Id], (upErr) => {
                        if (upErr) {
                            return res.status(500).json({ message: 'Erro ao Atualizar Presenca do Usuario', error: upErr });
                        }
                        db.query(sqlInsert, [data[0].Id], (insertErr) => {
                            if (insertErr) {
                                return res.status(500).json({ message: 'Erro ao Inserir nova Entrada em Horarios', error: insertErr });
                            }
                            return res.json(usuarioSeguro);
                        });
                    });
                    return;
                }
            }

            return res.json('Informações incorretas');
        });
    });
});

app.post('/marcar-saida', (req, res) => {
    const { Id } = req.body;

    limparPontosExpirados(() => {
        const sqlUpdateSaida = 'UPDATE Horarios SET Saida = NOW() WHERE isnull(Saida) AND IdUsuario = ?';
        const sqlUpdatePresente = 'UPDATE Usuario SET esta_na_sede = 0, horas = ADDTIME(horas, ?) WHERE Id = ?';
        const sqlSelectUser = 'SELECT Id, esta_na_sede FROM Usuario WHERE Id = ?';
        const sqlSelectHora = 'SELECT Id, Entrada FROM Horarios WHERE isnull(Saida) AND IdUsuario = ?';
        const sqlSelectHoraSaida = 'SELECT Saida FROM Horarios WHERE Id = ?';

        db.query(sqlSelectUser, [Id], (err, data) => {
            if (err) {
                return res.status(500).json({ message: 'Erro no Login', error: err });
            }
            if (data.length > 0 && data[0].esta_na_sede != 0) {
                db.query(sqlSelectHora, [data[0].Id], (slHErr, slHora) => {
                    if (slHErr) {
                        return res.status(500).json({ message: 'Erro no Select Horario', error: slHErr });
                    }
                    if (!slHora || slHora.length === 0) {
                        return res.status(400).json({ message: 'Registro de entrada em aberto não encontrado' });
                    }

                    const entrada = new Date(slHora[0].Entrada);

                    db.query(sqlUpdateSaida, [data[0].Id], (upSErr) => {
                        if (upSErr) {
                            return res.status(500).json({ message: 'Erro no Update Saida', error: upSErr });
                        }
                        db.query(sqlSelectHoraSaida, [slHora[0].Id], (slHSErr, slHSaida) => {
                            if (slHSErr) {
                                return res.status(500).json({ message: 'Erro na consulta do Select Saida Horarios', error: slHSErr });
                            }

                            const saida = new Date(slHSaida[0].Saida);
                            const maxMillis = 12 * 60 * 60 * 1000;
                            const diffMillis = Math.min(Math.max(saida - entrada, 0), maxMillis);

                            const diffHoras = diffMillis / (1000 * 60 * 60);
                            const horas = Math.floor(diffHoras);
                            const minutos = Math.floor((diffHoras - horas) * 60);
                            const segundos = Math.floor(((diffHoras - horas) * 60 - minutos) * 60);

                            const horaFormatada = `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}:${String(segundos).padStart(2, '0')}`;

                            db.query(sqlUpdatePresente, [horaFormatada, data[0].Id], (upErr) => {
                                if (upErr) {
                                    return res.status(500).json({ message: 'Erro no Update Presenca no Usuario', error: upErr });
                                }
                                return res.json('Saida marcada com sucesso');
                            });
                        });
                    });
                });
            } else {
                return res.json('Informações incorretas');
            }
        });
    });
});

app.get('/membros-presentes', (req, res) => {
    limparPontosExpirados(() => {
        const sql = 'SELECT Usuario.Id as Id, Nome, Email, Cargo, horas, Entrada FROM Usuario INNER JOIN Horarios on Usuario.Id = Horarios.IdUsuario WHERE esta_na_sede = 1 AND isnull(Horarios.Saida)';
        db.query(sql, (err, data) => {
            if (err) return res.status(500).json({ message: 'Erro na Consulta Membros Presentes', error: err });
            return res.json(data);
        });
    });
});

app.get('/ranking-membros', (req, res) => {
    const sql = 'SELECT Id, Nome, Email, Cargo, horas FROM Usuario ORDER BY horas DESC;';
    db.query(sql, (err, data) => {
        if (err) return res.status(500).json({ message: 'Erro na Consulta Ranking dos Membros', error: err });
        return res.json(data);
    });
});

app.post('/admin/resumo-dia', authLimiter, (req, res) => {
    const { adminEmail, adminSenha } = req.body;

    autenticarAdmin(adminEmail, adminSenha, (authErr, admin) => {
        if (authErr) {
            return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        }
        if (!admin) {
            return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });
        }

        const sql = `
            SELECT
                h.Id AS HorarioId,
                h.IdUsuario,
                u.Nome,
                u.Email,
                u.Cargo,
                u.esta_na_sede,
                u.horas AS horas_totais,
                h.Entrada,
                h.Saida,
                h.aviso_ponto_aberto_enviado
            FROM Horarios h
            INNER JOIN Usuario u ON u.Id = h.IdUsuario
            WHERE DATE(CONVERT_TZ(h.Entrada, '+00:00', '-03:00')) = DATE(CONVERT_TZ(NOW(), '+00:00', '-03:00'))
            ORDER BY h.Entrada DESC
        `;

        db.query(sql, (err, rows) => {
            if (err) {
                console.error('Erro ao consultar resumo do dia:', err);
                return res.status(500).json({ message: 'Erro ao buscar registros do dia.' });
            }
            return res.json({ registros: rows || [] });
        });
    });
});

app.post('/admin/fechar-ponto', authLimiter, (req, res) => {
    const { adminEmail, adminSenha, usuarioId, contabilizarHoras = false } = req.body;

    if (!usuarioId) {
        return res.status(400).json({ message: 'Informe o ID do membro (usuarioId).' });
    }

    autenticarAdmin(adminEmail, adminSenha, (authErr, admin) => {
        if (authErr) {
            return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        }
        if (!admin) {
            return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });
        }

        const sqlAberto = 'SELECT Id, Entrada FROM Horarios WHERE IdUsuario = ? AND Saida IS NULL ORDER BY Id DESC LIMIT 1';
        db.query(sqlAberto, [usuarioId], (slErr, horarios) => {
            if (slErr) {
                return res.status(500).json({ message: 'Erro ao consultar ponto aberto.' });
            }

            if (!horarios || horarios.length === 0) {
                db.query('UPDATE Usuario SET esta_na_sede = 0 WHERE Id = ?', [usuarioId], (upUserErr) => {
                    if (upUserErr) {
                        return res.status(500).json({ message: 'Erro ao liberar status do membro.' });
                    }
                    return res.json({ message: 'Nenhum horário aberto encontrado; status esta_na_sede ajustado para 0.' });
                });
                return;
            }

            const horario = horarios[0];
            const entrada = new Date(horario.Entrada);
            const agora = new Date();

            let acrescimoFormatado = '00:00:00';
            if (contabilizarHoras) {
                const maxMillis = 12 * 60 * 60 * 1000;
                const diffMillis = Math.min(Math.max(agora - entrada, 0), maxMillis);
                const diffHoras = diffMillis / (1000 * 60 * 60);
                const h = Math.floor(diffHoras);
                const m = Math.floor((diffHoras - h) * 60);
                const s = Math.floor(((diffHoras - h) * 60 - m) * 60);
                acrescimoFormatado = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
            }

            const saidaDestino = contabilizarHoras ? agora : entrada;

            db.query(
                'UPDATE Horarios SET Saida = ? WHERE Id = ? AND Saida IS NULL',
                [saidaDestino, horario.Id],
                (upHErr) => {
                    if (upHErr) {
                        return res.status(500).json({ message: 'Erro ao encerrar registro em Horarios.' });
                    }

                    const sqlAtualizaUsuario = contabilizarHoras
                        ? 'UPDATE Usuario SET esta_na_sede = 0, horas = ADDTIME(horas, ?) WHERE Id = ?'
                        : 'UPDATE Usuario SET esta_na_sede = 0 WHERE Id = ?';
                    const paramsUsuario = contabilizarHoras ? [acrescimoFormatado, usuarioId] : [usuarioId];

                    db.query(sqlAtualizaUsuario, paramsUsuario, (upUErr) => {
                        if (upUErr) {
                            return res.status(500).json({ message: 'Erro ao atualizar usuário.' });
                        }
                        return res.json({
                            message: contabilizarHoras
                                ? `Ponto encerrado e +${acrescimoFormatado} contabilizados.`
                                : 'Ponto encerrado sem adicionar horas ao ranking.',
                        });
                    });
                }
            );
        });
    });
});

app.post('/admin/ajustar-horas', authLimiter, (req, res) => {
    const { adminEmail, adminSenha, usuarioId, horas, modo = 'definir' } = req.body;
    const regexHora = /^\d{2,4}:\d{2}:\d{2}$/;

    if (!usuarioId || !regexHora.test(String(horas || '').trim())) {
        return res.status(400).json({
            message: 'Informe usuarioId e horas válidas no formato HH:MM:SS (ex.: 04:30:00).',
        });
    }

    autenticarAdmin(adminEmail, adminSenha, (authErr, admin) => {
        if (authErr) {
            return res.status(500).json({ message: 'Erro ao validar permissão administrativa.' });
        }
        if (!admin) {
            return res.status(403).json({ message: 'Acesso negado. Credenciais de administrador inválidas.' });
        }

        const valorLimpo = String(horas).trim();
        const sql =
            modo === 'somar'
                ? 'UPDATE Usuario SET horas = ADDTIME(horas, ?) WHERE Id = ?'
                : 'UPDATE Usuario SET horas = ? WHERE Id = ?';

        db.query(sql, [valorLimpo, usuarioId], (err, result) => {
            if (err) {
                return res.status(500).json({ message: 'Erro ao ajustar horas do membro.' });
            }
            if (!result || result.affectedRows === 0) {
                return res.status(404).json({ message: 'Membro não encontrado.' });
            }
            return res.json({
                message:
                    modo === 'somar'
                        ? `Adicionado +${valorLimpo} ao total de horas do membro.`
                        : `Total de horas do membro definido para ${valorLimpo}.`,
            });
        });
    });
});

app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}...`);
});