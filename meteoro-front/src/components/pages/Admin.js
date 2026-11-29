import React, { useState, useCallback } from "react";
import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import Collapse from "@mui/material/Collapse";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Chip from "@mui/material/Chip";
import MenuItem from "@mui/material/MenuItem";
import FormControlLabel from "@mui/material/FormControlLabel";
import Checkbox from "@mui/material/Checkbox";
import Divider from "@mui/material/Divider";
import Grid from "@mui/material/Grid";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import axios from "axios";

const API_URL = "https://meteoro-mxev.onrender.com";

const Perm = {
  u: "usuario",
};

export function checkPermissoes(path, p, configuracoesExtra) {
  if (p === null || p === undefined) {
    return false;
  }

  switch (path) {
    case "/admin":
      return p === Perm.u && Boolean(configuracoesExtra?.whatsapp_v2);
    default:
      return true;
  }
}

const theme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#ffa500",
    },
    secondary: {
      main: "#db562b",
    },
  },
  shape: {
    borderRadius: 12,
  },
});

function formatarDataHoraBrasilia(valor) {
  if (!valor) return "-";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      dateStyle: "short",
      timeStyle: "medium",
    }).format(new Date(valor));
  } catch {
    return String(valor);
  }
}

function Admin() {
  const [adminEmail, setAdminEmail] = useState("diogo.carvalho@encautech.com");
  const [adminSenha, setAdminSenha] = useState("");
  const [autenticado, setAutenticado] = useState(false);

  const [registrosDia, setRegistrosDia] = useState([]);
  const [membros, setMembros] = useState([]);

  const [carregandoResumo, setCarregandoResumo] = useState(false);
  const [fechandoUsuarioId, setFechandoUsuarioId] = useState(null);
  const [contabilizarAoFechar, setContabilizarAoFechar] = useState(false);

  const [usuarioSelecionadoId, setUsuarioSelecionadoId] = useState("");
  const [horasAjuste, setHorasAjuste] = useState("00:00:00");
  const [modoAjuste, setModoAjuste] = useState("somar");
  const [salvandoHoras, setSalvandoHoras] = useState(false);

  const [alerta, setAlerta] = useState({ open: false, severity: "info", message: "" });

  const mostrarAlerta = useCallback((severity, message) => {
    setAlerta({ open: true, severity, message });
  }, []);

  const fecharAlerta = () => {
    setAlerta((prev) => ({ ...prev, open: false }));
  };

  const carregarDadosAdmin = useCallback(
    async (e) => {
      if (e) e.preventDefault();

      if (!adminEmail.trim() || !adminSenha) {
        mostrarAlerta("warning", "Informe o e-mail e a senha de administrador.");
        return;
      }

      setCarregandoResumo(true);
      fecharAlerta();

      try {
        const [resResumo, resMembros] = await Promise.all([
          axios.post(
            `${API_URL}/admin/resumo-dia`,
            {
              adminEmail: adminEmail.trim(),
              adminSenha,
            },
            { timeout: 15000 }
          ),
          axios.get(`${API_URL}/ranking-membros`, { timeout: 15000 }),
        ]);

        setRegistrosDia(Array.isArray(resResumo.data?.registros) ? resResumo.data.registros : []);
        const listaMembros = Array.isArray(resMembros.data) ? resMembros.data : [];
        setMembros(listaMembros);
        setAutenticado(true);

        if (!usuarioSelecionadoId && listaMembros.length > 0) {
          setUsuarioSelecionadoId(String(listaMembros[0].Id));
        }
      } catch (err) {
        console.error("Erro ao autenticar/carregar painel admin:", err);
        setAutenticado(false);
        const status = err?.response?.status;
        if (status === 403) {
          mostrarAlerta("error", err.response?.data?.message || "Credenciais de administrador inválidas.");
        } else if (status === 429) {
          mostrarAlerta("warning", err.response?.data?.message || "Muitas tentativas. Aguarde alguns minutos.");
        } else {
          mostrarAlerta("error", err.response?.data?.message || "Erro ao carregar dados administrativos.");
        }
      } finally {
        setCarregandoResumo(false);
      }
    },
    [adminEmail, adminSenha, mostrarAlerta, usuarioSelecionadoId]
  );

  const handleFecharPonto = async (usuarioId, contabilizarHoras) => {
    if (!usuarioId || fechandoUsuarioId) return;

    setFechandoUsuarioId(String(usuarioId));
    fecharAlerta();

    try {
      const res = await axios.post(
        `${API_URL}/admin/fechar-ponto`,
        {
          adminEmail: adminEmail.trim(),
          adminSenha,
          usuarioId: Number(usuarioId),
          contabilizarHoras,
        },
        { timeout: 15000 }
      );

      mostrarAlerta("success", res.data?.message || "Ponto encerrado com sucesso.");
      await carregarDadosAdmin();
    } catch (err) {
      console.error("Erro ao fechar ponto manualmente:", err);
      mostrarAlerta("error", err.response?.data?.message || "Erro ao encerrar o ponto do membro.");
    } finally {
      setFechandoUsuarioId(null);
    }
  };

  const handleAjustarHoras = async (e) => {
    e.preventDefault();
    if (salvandoHoras) return;

    if (!usuarioSelecionadoId) {
      mostrarAlerta("warning", "Selecione um membro para ajustar as horas.");
      return;
    }

    const regexHora = /^\d{2,4}:\d{2}:\d{2}$/;
    if (!regexHora.test(horasAjuste.trim())) {
      mostrarAlerta("warning", "Formato inválido. Use HH:MM:SS (ex.: 02:30:00).");
      return;
    }

    setSalvandoHoras(true);
    fecharAlerta();

    try {
      const res = await axios.post(
        `${API_URL}/admin/ajustar-horas`,
        {
          adminEmail: adminEmail.trim(),
          adminSenha,
          usuarioId: Number(usuarioSelecionadoId),
          horas: horasAjuste.trim(),
          modo: modoAjuste,
        },
        { timeout: 15000 }
      );

      mostrarAlerta("success", res.data?.message || "Horas ajustadas com sucesso.");
      await carregarDadosAdmin();
    } catch (err) {
      console.error("Erro ao ajustar horas:", err);
      mostrarAlerta("error", err.response?.data?.message || "Erro ao ajustar horas do membro.");
    } finally {
      setSalvandoHoras(false);
    }
  };

  const pontosAbertos = registrosDia.filter((r) => !r.Saida);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 3, flexWrap: "wrap", gap: 2 }}>
          <Box>
            <Typography variant="h4" fontWeight={700}>
              Administração - Meteoro
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Auditoria diária de pontos, encerramento manual e ajuste de horas (Encautech)
            </Typography>
          </Box>
          <Button variant="outlined" color="secondary" href="/presenca">
            Voltar para Presença
          </Button>
        </Box>

        <Box sx={{ mb: 2 }}>
          <Collapse in={alerta.open}>
            <Alert severity={alerta.severity} onClose={fecharAlerta}>
              {alerta.message}
            </Alert>
          </Collapse>
        </Box>

        <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
          <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
            Autenticação Administrativa
          </Typography>
          <Box component="form" onSubmit={carregarDadosAdmin}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} md={5}>
                <TextField
                  fullWidth
                  size="small"
                  type="email"
                  label="E-mail do Administrador"
                  value={adminEmail}
                  disabled={carregandoResumo}
                  onChange={(e) => setAdminEmail(e.target.value)}
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth
                  size="small"
                  type="password"
                  label="Senha do Administrador"
                  value={adminSenha}
                  disabled={carregandoResumo}
                  onChange={(e) => setAdminSenha(e.target.value)}
                />
              </Grid>
              <Grid item xs={12} md={3}>
                <Button
                  type="submit"
                  fullWidth
                  variant="contained"
                  color="primary"
                  disabled={carregandoResumo}
                >
                  {carregandoResumo ? "Carregando..." : autenticado ? "Atualizar Painel" : "Acessar Painel"}
                </Button>
              </Grid>
            </Grid>
          </Box>
        </Paper>

        {autenticado && (
          <>
            <Grid container spacing={3} sx={{ mb: 3 }}>
              <Grid item xs={12} md={5}>
                <Paper elevation={2} sx={{ p: 3, height: "100%" }}>
                  <Typography variant="h6" fontWeight={600} sx={{ mb: 1 }}>
                    Resumo de Hoje
                  </Typography>
                  <Divider sx={{ mb: 2 }} />
                  <Typography variant="body1" sx={{ mb: 1 }}>
                    Total de registros hoje: <strong>{registrosDia.length}</strong>
                  </Typography>
                  <Typography variant="body1" sx={{ mb: 2 }}>
                    Pontos atualmente abertos: <strong>{pontosAbertos.length}</strong>
                  </Typography>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={contabilizarAoFechar}
                        onChange={(e) => setContabilizarAoFechar(e.target.checked)}
                      />
                    }
                    label="Contabilizar horas até agora ao encerrar ponto manualmente"
                  />
                  <Typography variant="caption" color="text.secondary" display="block">
                    Desmarcado: encerra o ponto sem somar horas no ranking (recomendado para pontos esquecidos).
                  </Typography>
                </Paper>
              </Grid>

              <Grid item xs={12} md={7}>
                <Paper elevation={2} sx={{ p: 3, height: "100%" }}>
                  <Typography variant="h6" fontWeight={600} sx={{ mb: 1 }}>
                    Ajuste Manual de Horas
                  </Typography>
                  <Divider sx={{ mb: 2 }} />
                  <Box component="form" onSubmit={handleAjustarHoras}>
                    <Grid container spacing={2}>
                      <Grid item xs={12}>
                        <TextField
                          select
                          fullWidth
                          size="small"
                          label="Membro"
                          value={usuarioSelecionadoId}
                          disabled={salvandoHoras}
                          onChange={(e) => setUsuarioSelecionadoId(e.target.value)}
                        >
                          {membros.map((m) => (
                            <MenuItem key={m.Id} value={String(m.Id)}>
                              {m.Nome} ({m.Cargo}) — Total atual: {m.horas || "00:00:00"}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Grid>
                      <Grid item xs={12} sm={5}>
                        <TextField
                          select
                          fullWidth
                          size="small"
                          label="Operação"
                          value={modoAjuste}
                          disabled={salvandoHoras}
                          onChange={(e) => setModoAjuste(e.target.value)}
                        >
                          <MenuItem value="somar">Somar ao total (+)</MenuItem>
                          <MenuItem value="definir">Substituir total (=)</MenuItem>
                        </TextField>
                      </Grid>
                      <Grid item xs={12} sm={4}>
                        <TextField
                          fullWidth
                          size="small"
                          label="Tempo (HH:MM:SS)"
                          placeholder="01:30:00"
                          value={horasAjuste}
                          disabled={salvandoHoras}
                          onChange={(e) => setHorasAjuste(e.target.value)}
                        />
                      </Grid>
                      <Grid item xs={12} sm={3}>
                        <Button
                          type="submit"
                          fullWidth
                          variant="contained"
                          color="secondary"
                          disabled={salvandoHoras}
                          sx={{ height: "40px" }}
                        >
                          {salvandoHoras ? "Salvando..." : "Aplicar"}
                        </Button>
                      </Grid>
                    </Grid>
                  </Box>
                </Paper>
              </Grid>
            </Grid>

            <Paper elevation={2} sx={{ p: 3 }}>
              <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                Registros de Ponto de Hoje (Brasília)
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell><strong>Membro</strong></TableCell>
                      <TableCell><strong>Cargo</strong></TableCell>
                      <TableCell><strong>Entrada</strong></TableCell>
                      <TableCell><strong>Saída</strong></TableCell>
                      <TableCell><strong>Status</strong></TableCell>
                      <TableCell><strong>Total Ranking</strong></TableCell>
                      <TableCell align="right"><strong>Ação</strong></TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {registrosDia.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} align="center" sx={{ py: 3 }}>
                          Nenhum registro de entrada encontrado hoje.
                        </TableCell>
                      </TableRow>
                    ) : (
                      registrosDia.map((reg) => {
                        const aberto = !reg.Saida;
                        const encerradoAuto = Number(reg.aviso_ponto_aberto_enviado) === 1;

                        return (
                          <TableRow key={reg.HorarioId}>
                            <TableCell>{reg.Nome}</TableCell>
                            <TableCell>{reg.Cargo}</TableCell>
                            <TableCell>{formatarDataHoraBrasilia(reg.Entrada)}</TableCell>
                            <TableCell>{aberto ? "Em aberto" : formatarDataHoraBrasilia(reg.Saida)}</TableCell>
                            <TableCell>
                              {aberto ? (
                                <Chip label="Na sede" color="warning" size="small" />
                              ) : encerradoAuto ? (
                                <Chip label="Fechado auto (19h)" color="error" size="small" />
                              ) : (
                                <Chip label="Encerrado" color="success" size="small" />
                              )}
                            </TableCell>
                            <TableCell>{reg.horas_totais || "00:00:00"}</TableCell>
                            <TableCell align="right">
                              {aberto ? (
                                <Button
                                  size="small"
                                  variant="contained"
                                  color="secondary"
                                  disabled={fechandoUsuarioId === String(reg.IdUsuario)}
                                  onClick={() => handleFecharPonto(reg.IdUsuario, contabilizarAoFechar)}
                                >
                                  {fechandoUsuarioId === String(reg.IdUsuario) ? "Fechando..." : "Fechar Ponto"}
                                </Button>
                              ) : (
                                "-"
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          </>
        )}
      </Container>
    </ThemeProvider>
  );
}

export default Admin;