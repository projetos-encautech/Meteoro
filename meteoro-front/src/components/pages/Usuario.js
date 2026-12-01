import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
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

  useEffect(() => {
    const syncSessao = () => {
      const idAtual = obterUsuarioAtivoSessao();
      setUsuarioId(idAtual);
      if (!idAtual) {
        navigate("/", { replace: true });
      }
    };
    window.addEventListener(EVENTO_SESSAO_ATUALIZADA, syncSessao);
    return () => window.removeEventListener(EVENTO_SESSAO_ATUALIZADA, syncSessao);
  }, [navigate]);

  useEffect(() => {
    if (!usuarioId) {
      navigate("/", { replace: true });
    }
  }, [usuarioId, navigate]);

  const buscarNomeMembro = useCallback(async () => {
    if (!usuarioId) return;
    try {
      const res = await axios.get(`${API_URL}/membros-presentes`, { timeout: 15000 });
      const lista = Array.isArray(res.data) ? res.data : [];
      const encontrado = lista.find((m) => String(m.Id) === String(usuarioId));
      if (encontrado?.Nome) {
        setNomeMembro(encontrado.Nome);
      }
    } catch {
      // Mantém saudação genérica caso a lista não tenha o nome no momento
    }
  }, [usuarioId]);

  useEffect(() => {
    buscarNomeMembro();
  }, [buscarNomeMembro, atualizacaoKey]);

  function handleSair() {
    salvarUsuarioAtivoSessao(null);
    navigate("/", { replace: true });
  }

  if (!usuarioId) {
    return null;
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
        </Box>
      </Box>
    </ThemeProvider>
  );
}

export default User;