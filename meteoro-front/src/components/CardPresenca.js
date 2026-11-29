import React, { useState, useEffect, useCallback } from "react";
import Card from '@mui/material/Card';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Avatar from '@mui/material/Avatar';
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import Alert from "@mui/material/Alert";
import Collapse from "@mui/material/Collapse";
import { ThemeProvider, createTheme } from '@mui/material/styles';

import axios from "axios";

import Relogio from "./Relogio";

const API_URL = "https://meteoro-mxev.onrender.com";

// Coordenadas da sede (CEFET-MG Leopoldina) e raio permitido em metros
const SEDE_LAT = -21.533;
const SEDE_LNG = -42.635;
const RAIO_PERMITIDO_METROS = 150;

function calcularDistanciaMetros(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) *
    Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

const titleFontSize = "1rem";
const subtitleFontSize = "0.75rem";
const family = "'Open Sans', sans-serif";

const theme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#ffa500',
    },
    secondary: {
      main: '#db562b',
    },
  },
  props: {
    MuiButton: { size: 'large' },
    MuiButtonGroup: { size: 'large' },
    MuiCheckbox: { size: 'large' },
    MuiFab: { size: 'large' },
    MuiFormControl: { margin: 'dense', size: 'large' },
    MuiFormHelperText: { margin: 'dense' },
    MuiIconButton: { size: 'large' },
    MuiInputBase: { margin: 'dense' },
    MuiInputLabel: { margin: 'dense' },
    MuiRadio: { size: 'large' },
    MuiSwitch: { size: 'large' },
    MuiTextField: { margin: 'dense', size: 'large' },
  },
  shape: {
    borderRadius: 16,
  },
});

const tutorInfoStyles = () => ({
  title: {
    fontFamily: family,
    color: "#4d4b5f",
    fontSize: titleFontSize,
    lineHeight: 1.2,
    fontWeight: 700,
    marginBottom: "0.125rem",
  },
  subtitle: {
    fontFamily: family,
    color: "#696c6f",
    fontWeight: 500,
    fontSize: subtitleFontSize,
    lineHeight: 1.4,
  },
});

function CardPresenca({ atualizacaoKey = 0, onSaidaRegistrada }) {
  const [userData, setUserData] = useState([]);
  const [saindoId, setSaindoId] = useState(null);
  const [alerta, setAlerta] = useState({ open: false, severity: 'info', message: '' });

  const mostrarAlerta = useCallback((severity, message) => {
    setAlerta({ open: true, severity, message });
  }, []);

  const fecharAlerta = () => {
    setAlerta((prev) => ({ ...prev, open: false }));
  };

  const fetchData = useCallback(async () => {
    try {
      const response = await axios.get(`${API_URL}/membros-presentes`, { timeout: 15000 });
      setUserData(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      console.error('Erro ao buscar dados da API:', error);
      mostrarAlerta('error', 'Não foi possível atualizar a lista de pontos abertos.');
    }
  }, [mostrarAlerta]);

  useEffect(() => {
    fetchData();
  }, [fetchData, atualizacaoKey]);

  function handleSair(event) {
    event.preventDefault();
    const Id = event.currentTarget.dataset.userId;
    if (!Id || saindoId) return;

    fecharAlerta();

    if (!navigator.geolocation) {
      mostrarAlerta('error', 'Geolocalização não é suportada por este navegador.');
      return;
    }

    setSaindoId(String(Id));

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const distancia = calcularDistanciaMetros(latitude, longitude, SEDE_LAT, SEDE_LNG);

        if (distancia <= RAIO_PERMITIDO_METROS) {
          axios
            .post(`${API_URL}/marcar-saida`, { Id }, { timeout: 15000 })
            .then(async (res) => {
              if (res.data === 'Informações incorretas') {
                await fetchData();
                if (onSaidaRegistrada) onSaidaRegistrada();
                mostrarAlerta('info', 'Este ponto já havia sido encerrado. A lista foi sincronizada.');
                return;
              }
              await fetchData();
              if (onSaidaRegistrada) {
                onSaidaRegistrada();
              } else {
                window.location.reload();
              }
              mostrarAlerta('success', 'Saída registrada e horas atualizadas com sucesso!');
            })
            .catch(async (err) => {
              console.error(err);
              await fetchData();
              mostrarAlerta('error', err?.response?.data?.message || 'Erro ao registrar saída.');
            })
            .finally(() => setSaindoId(null));
        } else {
          setSaindoId(null);
          mostrarAlerta(
            'warning',
            `É necessário estar na sede para fechar o ponto (distância atual: ${Math.round(distancia)}m).`
          );
        }
      },
      (error) => {
        setSaindoId(null);
        mostrarAlerta(
          'error',
          `Não foi possível obter sua localização. Ative o GPS/permissão de localização e tente novamente. (${error.message})`
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  }

  return (
    <>
      <Box sx={{ mt: 1.5 }}>
        <Collapse in={alerta.open}>
          <Alert severity={alerta.severity} onClose={fecharAlerta}>
            {alerta.message}
          </Alert>
        </Collapse>
      </Box>

      {userData.map((user) => (
        <ThemeProvider theme={theme} key={user.Id}>
          <Card
            sx={{
              maxWidth: 300,
              maxHeight: 250,
              borderRadius: "12px",
              marginTop: 2.0,
              minWidth: 256,
              minHeight: 190,
              textAlign: "center",
              boxShadow:
                "0 2px 4px -2px rgba(0,0,0,0.24), 0 4px 24px -2px rgba(0, 0, 0, 0.2)",
            }}
          >
            <Box
              display="flex"
              p={1.5}
              maxWidth={350}
              gap={1}
              sx={{ alignItems: "center", marginTop: 2.0 }}
            >
              <Box>
                <Avatar
                  src={''}
                  sx={{ borderRadius: 3, width: 48, height: 48 }}
                >E</Avatar>
              </Box>
              <div sx={{ flex: "auto" }} useStyles={tutorInfoStyles}>
                <Typography>{user.Nome}</Typography>
                <Typography>{user.Cargo}</Typography>
              </div>
            </Box>

            <Divider light />
            <Box display={"flex"}>
              <Box
                p={1}
                flex={"auto"}
                sx={{
                  position: "relative",
                  "&:not(:last-of-type)": {
                    "&:after": {
                      content: '" "',
                      display: "block",
                      position: "absolute",
                      height: "50%",
                      width: "1px",
                      backgroundColor: "rgba(0 0 0 / 0.08)",
                      top: "50%",
                      right: 0,
                      transform: "translateY(-50%)",
                    },
                  },
                }}
              >
                <Box
                  sx={{
                    fontSize: 10,
                    color: "grey.500",
                    fontWeight: 500,
                    fontFamily:
                      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                    margin: 0,
                  }}
                >
                  Horas
                </Box>
                <Box
                  component="p"
                  sx={{
                    fontSize: 14,
                    fontWeight: "bold",
                    marginBottom: 0.5,
                    letterSpacing: "1px",
                  }}
                >
                  <Typography gutterBottom variant="h3" component="div">
                    <Relogio horas={user.horas} Entrada={user.Entrada} />
                  </Typography>
                </Box>
              </Box>
              <Box
                p={1}
                flex={"auto"}
                sx={{
                  position: "relative",
                  "&:not(:last-of-type)": {
                    "&:after": {
                      content: '" "',
                      display: "block",
                      position: "absolute",
                      height: "50%",
                      width: "1px",
                      backgroundColor: "rgba(0 0 0 / 0.08)",
                      top: "50%",
                      right: 0,
                      transform: "translateY(-50%)",
                    },
                  },
                }}
              >
                <Box
                  component="p"
                  sx={{
                    fontSize: 20,
                    fontWeight: "bold",
                    marginTop: 2.0,
                    letterSpacing: "1px",
                  }}
                >
                  <Button
                    color="primary"
                    variant="contained"
                    size="medium"
                    disabled={saindoId === String(user.Id)}
                    onClick={handleSair}
                    data-user-id={user.Id}
                  >
                    {saindoId === String(user.Id) ? "..." : "Sair"}
                  </Button>
                </Box>
              </Box>
            </Box>
          </Card>
        </ThemeProvider>
      ))}
    </>
  );
}

export default CardPresenca;