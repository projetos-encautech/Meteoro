import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import LogoutIcon from "@mui/icons-material/Logout";

import Sidebar from "../Sidebar";
import FormUsuario from "./FormUsuario";
import CardPresenca from "../CardPresenca";
import CardHorasFeita from "../CardHorasFeita";
import {
  obterUsuarioAtivoSessao,
  salvarUsuarioAtivoSessao,
  EVENTO_SESSAO_ATUALIZADA,
} from "../FormLogin";

const API_URL = "https://meteoro-mxev.onrender.com";

const theme = createTheme({
  palette: {
    mode: "light",
    primary: { main: "#ffa500" },
    secondary: { main: "#db562b" },
  },
  shape: { borderRadius: 16 },
});

function User() {
  const navigate = useNavigate();
  const [usuarioId, setUsuarioId] = useState(() => obterUsuarioAtivoSessao());
  const [nomeMembro, setNomeMembro] = useState("");
  const [atualizacaoKey, setAtualizacaoKey] = useState(0);
  const desmontadoRef = useRef(false);

  useEffect(() => {
    desmontadoRef.current = false;
    return () => {
      desmontadoRef.current = true;
    };
  }, []);

  useEffect(() => {
    const syncSessao = () => {
      if (desmontadoRef.current) return;
      const idAtual = obterUsuarioAtivoSessao();
      setUsuarioId(idAtual);
      if (!idAtual) {
        setNomeMembro("");
        navigate("/", { replace: true });
      }
    };
    window.addEventListener(EVENTO_SESSAO_ATUALIZADA, syncSessao);
    window.addEventListener("storage", syncSessao);
    return () => {
      window.removeEventListener(EVENTO_SESSAO_ATUALIZADA, syncSessao);
      window.removeEventListener("storage", syncSessao);
    };
  }, [navigate]);

  useEffect(() => {
    if (!usuarioId) {
      navigate("/", { replace: true });
    }
  }, [usuarioId, navigate]);

  const buscarNomeMembro = useCallback(async () => {
    if (!usuarioId) return;

    try {
      const resPresentes = await axios.get(`${API_URL}/membros-presentes`, { timeout: 15000 });
      if (desmontadoRef.current) return;

      const listaPresentes = Array.isArray(resPresentes.data) ? resPresentes.data : [];
      const encontradoPresente = listaPresentes.find((m) => String(m.Id) === String(usuarioId));
      if (encontradoPresente?.Nome) {
        setNomeMembro(encontradoPresente.Nome);
        return;
      }

      const resRanking = await axios.get(`${API_URL}/ranking-membros`, { timeout: 15000 });
      if (desmontadoRef.current) return;

      const listaRanking = Array.isArray(resRanking.data) ? resRanking.data : [];
      const encontradoRanking = listaRanking.find((m) => String(m.Id) === String(usuarioId));
      if (encontradoRanking?.Nome) {
        setNomeMembro(encontradoRanking.Nome);
      }
    } catch {
      // Mantém saudação genérica caso as endpoints não respondam no momento
    }
  }, [usuarioId]);

  useEffect(() => {
    buscarNomeMembro();
  }, [buscarNomeMembro]);

  useEffect(() => {
    if (!nomeMembro && atualizacaoKey > 0) {
      buscarNomeMembro();
    }
  }, [nomeMembro, atualizacaoKey, buscarNomeMembro]);

  function handleSair() {
    salvarUsuarioAtivoSessao(null);
    navigate("/", { replace: true });
  }

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          minHeight: "100vh",
          width: "100%",
          overflowX: "hidden",
        }}
      >
        <Sidebar />

        <Box
          component="main"
          sx={{
            flex: 1,
            minWidth: 0,
            maxWidth: 1120,
            width: "100%",
            mx: "auto",
            px: { xs: 2, md: 3 },
            py: 3,
          }}
        >
          {!usuarioId ? (
            <Alert severity="info">
              Nenhuma sessão ativa encontrada. Redirecionando para o início...
            </Alert>
          ) : (
            <>
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 1.5,
                  mb: 2.5,
                }}
              >
                <Typography variant="h5" fontWeight={700} color="#4d4b5f">
                  {nomeMembro ? `Olá, ${nomeMembro}` : "Área do Membro"}
                </Typography>

                <Button
                  type="button"
                  variant="outlined"
                  color="inherit"
                  startIcon={<LogoutIcon />}
                  onClick={handleSair}
                >
                  Sair
                </Button>
              </Box>

              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr 1fr" },
                  gap: 2.5,
                  alignItems: "start",
                }}
              >
                <Box>
                  <Typography variant="subtitle1" fontWeight={700} color="#4d4b5f" sx={{ mb: 1 }}>
                    Meu Ponto
                  </Typography>
                  <FormUsuario
                    atualizacaoKey={atualizacaoKey}
                    onPontoAlterado={() => setAtualizacaoKey((prev) => prev + 1)}
                  />
                </Box>

                <Box>
                  <Typography variant="subtitle1" fontWeight={700} color="#4d4b5f" sx={{ mb: 1 }}>
                    Presentes agora
                  </Typography>
                  <CardPresenca
                    atualizacaoKey={atualizacaoKey}
                    onSaidaRegistrada={() => setAtualizacaoKey((prev) => prev + 1)}
                  />
                </Box>

                <Box>
                  <Typography variant="subtitle1" fontWeight={700} color="#4d4b5f" sx={{ mb: 1 }}>
                    Ranking e horas
                  </Typography>
                  <CardHorasFeita atualizacaoKey={atualizacaoKey} />
                </Box>
              </Box>
            </>
          )}
        </Box>
      </Box>
    </ThemeProvider>
  );
}

export default User;