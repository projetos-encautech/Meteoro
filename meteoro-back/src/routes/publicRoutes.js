const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { db, limiters, estadoJobs, executarEmTransacao } = require('../config/db');
const {
    DEPARTAMENTO_PADRAO,
    SEDE_LAT_PADRAO,
    SEDE_LNG_PADRAO,
    RAIO_PERMITIDO_METROS_PADRAO,
    EXPEDIENTE_PADRAO,
} = require('../config/env');
const {
    parseIdPositivo,
    normalizarEmail,
    formatarResumoExpediente,
    estaDentroDoExpedienteConfigurado,
    normalizarCoordenada,
    avaliarLocalizacaoContraLocais,
    calcularDiferencaSegundos,
    formatarSegundosParaHHMMSS,
} = require('../utils/formatters');
const { enviarEmailBrevo } = require('../utils/auth');
const {
    obterConfigExpediente,
    obterLocaisPermitidosAtivos,
    obterTempoMinimoPontoSegundos,
    buscarDadosSemanaisMembros,
} = require('../utils/weeklyHours');
const {
    limparLogsAntigos,
    limparPontosExpirados,
    verificarENotificarMetasSemanais,
    verificarEEnviarAvisosPendenciaEncerramento,
    verificarEEnviarRelatorioEncerramentoGP,
    verificarEResetarHorasDomingo,
} = require('../jobs/scheduler');

function criarRotasPublicas() {
    const router = express.Router();
    const { emailLimiter, loginLimiter, pontoLimiter, logsLimiter } = limiters;

    router.get('/health', (req, res) => {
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

    router.post('/logs-usuario', logsLimiter, (req, res) => {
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

    router.get('/config-minimo-ponto', (req, res) => {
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

    router.get('/config-funcionamento', (req, res) => {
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

    router.get('/config-locais-ponto', (req, res) => {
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

    router.post('/esqueci-senha', emailLimiter, (req, res) => {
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

    router.post('/redefinir-senha', loginLimiter, async (req, res) => {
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

    router.post('/login', loginLimiter, (req, res) => {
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

    router.post('/marcar-presenca', pontoLimiter, async (req, res) => {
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

    router.post('/marcar-saida', async (req, res) => {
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

    router.get('/membros-presentes', (req, res) => {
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

    router.get('/ranking-membros', (req, res) => {
        buscarDadosSemanaisMembros((err, resultado) => {
            if (err) {
                console.error('Erro na consulta ranking dos membros:', err);
                return res.status(500).json({ message: 'Erro interno na consulta do ranking.' });
            }
            verificarENotificarMetasSemanais();
            return res.json(resultado);
        });
    });

    return router;
}

module.exports = { criarRotasPublicas };