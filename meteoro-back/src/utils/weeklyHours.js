const { db } = require('../config/db');
const {
    DEPARTAMENTO_PADRAO,
    TEMPO_MINIMO_PONTO_MINUTOS_PADRAO,
    SEDE_LAT_PADRAO,
    SEDE_LNG_PADRAO,
    RAIO_PERMITIDO_METROS_PADRAO,
    EXPEDIENTE_PADRAO,
} = require('../config/env');
const {
    normalizarMinutosMinimo,
    parsearExpedienteValor,
    normalizarRaioMetros,
    horaHHMMSSParaSegundos,
    formatarSegundosParaHHMMSS,
    obterIntervaloSemanaBrasilia,
} = require('./formatters');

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

module.exports = {
    obterConfigExpediente,
    obterLocaisPermitidosAtivos,
    obterTempoMinimoPontoSegundos,
    buscarDadosSemanaisMembros,
};