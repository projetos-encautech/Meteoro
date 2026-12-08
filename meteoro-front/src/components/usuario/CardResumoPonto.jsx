import React from "react";
import Card from "@mui/material/Card";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import CircularProgress from "@mui/material/CircularProgress";
import Relogio from "../Relogio";
import { obterIniciais } from "../../utils/pontoUsuarioHelpers";

function CardResumoPonto({
  carregando,
  membroAberto,
  perfilMembro,
  pontoAberto,
  nomeExibido,
  cargoExibido,
  minimoPontoMinutos,
  processandoAcao,
  etapaAcao,
  usuarioAtivoId,
  onAbrirPonto,
  onFecharPonto,
}) {
  const rotuloBotao = !processandoAcao
    ? pontoAberto
      ? "Fechar ponto"
      : "Abrir ponto"
    : etapaAcao === "gps"
      ? "Localizando..."
      : pontoAberto
        ? "Fechando ponto..."
        : "Abrindo ponto...";

  if (carregando && !membroAberto && !perfilMembro) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
        <CircularProgress size={28} color="primary" />
      </Box>
    );
  }

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 1.5,
        pb: 1,
      }}
    >
      <Card
        sx={{
          width: "100%",
          maxWidth: { xs: "100%", sm: 340 },
          borderRadius: "12px",
          boxShadow:
            "0 2px 4px -2px rgba(0,0,0,0.2), 0 4px 16px -2px rgba(0, 0, 0, 0.14)",
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1.5,
            p: 1.5,
          }}
        >
          <Avatar
            src=""
            sx={{
              borderRadius: 2.5,
              width: 44,
              height: 44,
              bgcolor: pontoAberto ? "primary.main" : "#4d4b5f",
              color: "#fff",
              fontWeight: 700,
              fontSize: "0.95rem",
              flexShrink: 0,
            }}
          >
            {obterIniciais(nomeExibido)}
          </Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography
              variant="subtitle2"
              fontWeight={700}
              color="#4d4b5f"
              noWrap
              title={nomeExibido}
            >
              {nomeExibido}
            </Typography>
            <Typography
              variant="caption"
              color="#696c6f"
              display="block"
              noWrap
              title={cargoExibido || (pontoAberto ? "Ponto aberto" : "Ponto fechado")}
            >
              {cargoExibido ||
                (pontoAberto
                  ? "Ponto aberto na sede"
                  : `Ponto fechado • Mínimo: ${minimoPontoMinutos} min`)}
            </Typography>
          </Box>
        </Box>

        <Divider />

        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            px: 1.5,
            py: 1.25,
          }}
        >
          <Box sx={{ width: "100%", textAlign: "center" }}>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: "block", fontSize: "0.68rem", fontWeight: 600 }}
            >
              {pontoAberto ? "Horas em aberto" : "Status atual"}
            </Typography>
            <Box
              sx={{
                fontSize: { xs: "0.95rem", sm: "1rem" },
                fontWeight: 700,
                color: "#222",
                mt: 0.25,
                "& h1, & h2, & h3, & h4, & h5, & h6, & p": {
                  fontSize: "inherit",
                  fontWeight: "inherit",
                  margin: 0,
                },
              }}
            >
              {pontoAberto ? (
                <Relogio horas={membroAberto.horas} Entrada={membroAberto.Entrada} />
              ) : (
                `Pronto para abrir (mín. ${minimoPontoMinutos} min)`
              )}
            </Box>
          </Box>
        </Box>
      </Card>

      <Box
        sx={{
          width: "100%",
          maxWidth: { xs: "100%", sm: 340 },
        }}
      >
        <Button
          type="button"
          color={pontoAberto ? "secondary" : "primary"}
          variant="contained"
          fullWidth
          disabled={processandoAcao || carregando || !usuarioAtivoId}
          onClick={pontoAberto ? onFecharPonto : onAbrirPonto}
          sx={{
            fontWeight: 700,
            py: 1.25,
            boxShadow: pontoAberto
              ? "0 4px 12px rgba(219, 86, 43, 0.35)"
              : "0 4px 12px rgba(255, 165, 0, 0.35)",
          }}
        >
          {rotuloBotao}
        </Button>
      </Box>
    </Box>
  );
}

export default CardResumoPonto;