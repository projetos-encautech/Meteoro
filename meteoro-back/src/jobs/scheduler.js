const { db, atualizarEstadoJob, executarEmTransacao } = require('../config/db');
const {
    EXPEDIENTE_PADRAO,
    ATRASO_EMAIL_ENCERRAMENTO_MINUTOS,
    RETENTION_LOGS_DIAS,
    LOTE_LIMPEZA_LOGS,
    BREVO_CONFIG,
} = require('../config/env');
const {
    formatarResumoExpediente,
    formatarSegundosParaHHMMSS,
    ehHorarioEnvioEncerramentoSemana,
    ehHorarioResetDomingo,
    formatarEntradaBrasilia,
    formatarDataBR,
    obterIntervaloSemanaBrasilia,
    jaPassouDoHorarioFimHoje,
} = require('../utils/formatters');
const { enviarEmailBrevo } = require('../utils/auth');
const { obterConfigExpediente, buscarDadosSemanaisMembros } = require('../utils/weeklyHours');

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
                            toEmail: BREVO_CONFIG.gpReportEmail,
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
                        console.log(`Relatório semanal GP enviado para ${BREVO_CONFIG.gpReportEmail} (${semanaInicio})`);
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

module.exports = {
    limparLogsAntigos,
    verificarENotificarMetasSemanais,
    verificarEEnviarAvisosPendenciaEncerramento,
    verificarEEnviarRelatorioEncerramentoGP,
    verificarEResetarHorasDomingo,
    limparPontosExpirados,
};
