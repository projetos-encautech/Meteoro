const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const bcrypt = require('bcryptjs');

const app = express();
app.use(express.json());
app.use(cors());

const PORT = process.env.PORT || 8081;

const db = mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 4000,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'meteoro',
    ssl: {
        minVersion: 'TLSv1.2',
        rejectUnauthorized: true
    }
});

db.connect((err) => {
    if (err) {
        console.error('Erro ao conectar ao banco de dados:', err);
        return;
    }
    console.log('Conectado ao banco de dados com sucesso!');
});

app.post('/login', (req, res) => {
    const { email, senha } = req.body;
    const emailNormalizado = (email || '').trim().toLowerCase();

    if (!emailNormalizado || !senha) {
        return res.json('Informações incorretas');
    }

    const sql = 'SELECT Id, Email, Senha, esta_na_sede FROM Usuario WHERE Email = ?';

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

app.post('/marcar-presenca', (req, res) => {
    const { email, senha } = req.body;
    const emailNormalizado = (email || '').trim().toLowerCase();

    if (!emailNormalizado || !senha) {
        return res.json('Informações incorretas');
    }

    const sqlInsert = 'INSERT INTO Horarios (IdUsuario, Entrada) VALUES (?, NOW())';
    const sqlUpdatePresente = 'UPDATE Usuario SET esta_na_sede = 1 WHERE Id = ?';
    const sqlSelectUser = 'SELECT Id, Senha, esta_na_sede, horas FROM Usuario WHERE Email = ?';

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

app.post('/marcar-saida', (req, res) => {
    const { Id } = req.body;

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
                        const diffMillis = saida - entrada;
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

app.get('/membros-presentes', (req, res) => {
    const sql = 'SELECT Usuario.Id as Id, Nome, Email, Cargo, horas, Entrada FROM Usuario INNER JOIN Horarios on Usuario.Id = Horarios.IdUsuario WHERE esta_na_sede = 1 AND isnull(Horarios.Saida)';
    db.query(sql, (err, data) => {
        if (err) return res.status(500).json({ message: 'Erro na Consulta Membros Presentes', error: err });
        return res.json(data);
    });
});

app.get('/ranking-membros', (req, res) => {
    const sql = 'SELECT Id, Nome, Email, Cargo, horas FROM Usuario ORDER BY horas DESC;';
    db.query(sql, (err, data) => {
        if (err) return res.status(500).json({ message: 'Erro na Consulta Ranking dos Membros', error: err });
        return res.json(data);
    });
});

app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}...`);
});