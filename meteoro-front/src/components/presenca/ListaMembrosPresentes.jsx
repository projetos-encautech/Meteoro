import React from "react";
import Card from "@mui/material/Card";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import CircularProgress from "@mui/material/CircularProgress";
import Relogio from "../Relogio";
import {
  obterHorasAcumuladasMembro,
  obterIniciais,
  formatarCargoDiretoria,
} from "../../utils/presencaHelpers";

function ListaMembrosPresentes({
  carregando,
  userData,
  proprioPontoAberto,
  encerrandoProprioPonto,
  etapaAcao,
  onFecharMeuPonto,
}) {
  const rotuloBotaoProprioPonto = !encerrandoProprioPonto
    ? "Fechar meu ponto"
    : etapaAcao === "gps"
      ? "Localizando..."
      : "Fechando ponto...";

  if (carregando && userData.length === 0) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
        <CircularProgress size={28} color="primary" />
      </Box>
    );
  }

  if (userData.length === 0) {
    return (
      <Card
        sx={{
          width: "100%",
          maxWidth: { xs: "100%", sm: 340 },
          mx: "auto",
          py: 3.5,
          px: 2,
          textAlign: "center",
          borderRadius: "12px",
          boxShadow:
            "0 2px 4px -2px rgba(0,0,0,0.2), 0 4px 16px -2px rgba(0, 0, 0, 0.14)",
        }}
      >
        <Typography variant="body2" color="text.secondary">
          Nenhum membro com ponto aberto no momento.
        </Typography>
      </Card>
    );
  }

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 1.5,
        width: "100%",
        maxWidth: { xs: "100%", sm: 340 },
        mx: "auto",
        pb: 0.5,
      }}
    >
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 1.5,
          width: "100%",
          maxHeight: proprioPontoAberto
            ? { xs: 360, md: "calc(100vh - 280px)" }
            : { xs: 420, md: "calc(100vh - 210px)" },
          overflowY: "auto",
          px: 0.5,
          py: 0.25,
        }}
      >
        {userData.map((user, index) => {
          const cargoDiretoria = formatarCargoDiretoria(user);

          return (
            <Card
              key={`${user.Id ?? "ponto"}-${index}`}
              sx={{
                width: "100%",
                flexShrink: 0,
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
                    bgcolor: "primary.main",
                    color: "#fff",
                    fontWeight: 700,
                    fontSize: "0.95rem",
                    flexShrink: 0,
                  }}
                >
                  {obterIniciais(user.Nome)}
                </Avatar>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography
                    variant="subtitle2"
                    fontWeight={700}
                    color="#4d4b5f"
                    noWrap
                    title={user.Nome}
                  >
                    {user.Nome}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="#696c6f"
                    display="block"
                    noWrap
                    title={cargoDiretoria}
                  >
                    {cargoDiretoria}
                  </Typography>
                </Box>
              </Box>

              <Divider />

              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto 1fr",
                  alignItems: "center",
                  px: 1.25,
                  py: 1.15,
                  gap: 1,
                }}
              >
                <Box sx={{ minWidth: 0, textAlign: "center" }}>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: "block", fontSize: "0.68rem", fontWeight: 600 }}
                  >
                    Tempo aberto
                  </Typography>
                  <Box
                    sx={{
                      fontSize: { xs: "0.92rem", sm: "0.98rem" },
                      fontWeight: 700,
                      color: "#222",
                      mt: 0.2,
                      "& h1, & h2, & h3, & h4, & h5, & h6, & p": {
                        fontSize: "inherit",
                        fontWeight: "inherit",
                        margin: 0,
                      },
                    }}
                  >
                    <Relogio horas={user.horas} Entrada={user.Entrada} />
                  </Box>
                </Box>

                <Divider orientation="vertical" flexItem />

                <Box sx={{ minWidth: 0, textAlign: "center" }}>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: "block", fontSize: "0.68rem", fontWeight: 600 }}
                  >
                    Horas acumuladas
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: { xs: "0.92rem", sm: "0.98rem" },
                      fontWeight: 700,
                      color: "#db562b",
                      mt: 0.2,
                    }}
                    noWrap
                  >
                    {obterHorasAcumuladasMembro(user)}
                  </Typography>
                </Box>
              </Box>
            </Card>
          );
        })}
      </Box>

      {proprioPontoAberto && (
        <Box
          sx={{
            width: "100%",
            flexShrink: 0,
          }}
        >
          <Button
            type="button"
            color="primary"
            variant="contained"
            fullWidth
            disabled={encerrandoProprioPonto}
            onClick={onFecharMeuPonto}
            sx={{
              fontWeight: 700,
              py: 1.25,
              boxShadow: "0 4px 12px rgba(255, 165, 0, 0.35)",
            }}
          >
            {rotuloBotaoProprioPonto}
          </Button>
        </Box>
      )}
    </Box>
  );
}

export default ListaMembrosPresentes;