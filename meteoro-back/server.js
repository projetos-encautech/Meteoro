const express = require('express');
const cors = require('cors');

const { PORT, ALLOWED_ORIGINS } = require('./src/config/env');
const { db } = require('./src/config/db');
const { criarRotasPublicas } = require('./src/routes/publicRoutes');
const { criarRotasAdmin } = require('./src/routes/adminRoutes');
const { limparLogsAntigos } = require('./src/jobs/scheduler');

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

app.use(criarRotasPublicas());
app.use(criarRotasAdmin());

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