require('dotenv').config();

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

const DB_CONFIG = {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 4000,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'meteoro',
};

const BREVO_CONFIG = {
    apiKey: process.env.BREVO_API_KEY,
    senderEmail: process.env.BREVO_SENDER_EMAIL || 'Diretoria.Projetos@encautech.com',
    senderName: process.env.BREVO_SENDER_NAME || 'Meteoro - Encautech',
    gpReportEmail: process.env.GP_REPORT_EMAIL || 'gp@encautech.com',
};

module.exports = {
    PORT,
    FUSO_BRASILIA,
    DEPARTAMENTO_PADRAO,
    TEMPO_MINIMO_PONTO_MINUTOS_PADRAO,
    SEDE_LAT_PADRAO,
    SEDE_LNG_PADRAO,
    RAIO_PERMITIDO_METROS_PADRAO,
    ATRASO_EMAIL_ENCERRAMENTO_MINUTOS,
    RETENTION_LOGS_DIAS,
    LOTE_LIMPEZA_LOGS,
    EXPEDIENTE_PADRAO,
    NOMES_DIAS_SEMANA,
    MAPA_DIA_SEMANA_EN_PARA_NUM,
    ALLOWED_ORIGINS,
    DB_CONFIG,
    BREVO_CONFIG,
};