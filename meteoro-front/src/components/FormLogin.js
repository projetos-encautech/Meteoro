import React, { useState } from "react";
import Button from '@mui/material/Button';
import CssBaseline from '@mui/material/CssBaseline';
import TextField from '@mui/material/TextField';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import Alert from '@mui/material/Alert';
import Collapse from '@mui/material/Collapse';

import axios from "axios";

const API_URL = "https://meteoro-mxev.onrender.com";

// Coordenadas da sede (CEFET-MG Leopoldina) e raio permitido em metros
const SEDE_LAT = -21.533;
const SEDE_LNG = -42.635;
const RAIO_PERMITIDO_METROS = 150;

function calcularDistanciaMetros(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Raio da Terra em metros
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

const AlertMessage = ({ open, severity, content, handleClose }) => (
  <Collapse in={open}>
    <Alert severity={severity} onClose={handleClose}>
      {content}
    </Alert>
  </Collapse>
);

function Formlogin() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [verificandoLocal, setVerificandoLocal] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertSeverity, setAlertSeverity] = useState('success');
  const [alertContent, setAlertContent] = useState('');

  const handleCloseAlert = () => {
    setAlertOpen(false);
  };

  function handelEntrar(event) {
    event.preventDefault();

    if (!navigator.geolocation) {
      alert('Geolocalização não é suportada por este navegador.');
      return;
    }

    setVerificandoLocal(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const distancia = calcularDistanciaMetros(latitude, longitude, SEDE_LAT, SEDE_LNG);

        if (distancia <= RAIO_PERMITIDO_METROS) {
          axios
            .post(`${API_URL}/marcar-presenca`, { email, senha })
            .then((res) => {
              const resposta = res.data;
              if (resposta === "Informações incorretas") {
                alert("As informações fornecidas estão incorretas ou este usuário já está logado.");
              } else {
                alert("Login com sucesso");
                window.location.reload();
              }
            })
            .catch((err) => {
              console.error(err);
              alert("Erro ao conectar com o servidor.");
            })
            .finally(() => setVerificandoLocal(false));
        } else {
          setVerificandoLocal(false);
          alert(`É necessário estar na sede para abrir o ponto (distância atual: ${Math.round(distancia)}m).`);
        }
      },
      (error) => {
        setVerificandoLocal(false);
        alert(`Não foi possível obter sua localização. Ative o GPS/permissão de localização e tente novamente. (${error.message})`);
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
      <AlertMessage
        open={alertOpen}
        severity={alertSeverity}
        content={alertContent}
        handleClose={handleCloseAlert}
      />
      <Container component="main" maxWidth="xs">
        <ThemeProvider theme={theme}>
          <CssBaseline />
          <Box
            sx={{
              marginTop: 8,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <Box component="form" noValidate sx={{ mt: 1 }}>
              <TextField
                margin="normal"
                type='email'
                required
                fullWidth
                id="Email"
                label="Email"
                name="Email"
                autoComplete="Email"
                autoFocus
                onChange={e => setEmail(e.target.value)}
              />
              <TextField
                margin="normal"
                name="Senha"
                type='password'
                required
                fullWidth
                id="Senha"
                label="Senha"
                onChange={e => setSenha(e.target.value)}
              />

              <Button
                type="submit"
                color="primary"
                fullWidth
                variant="contained"
                disabled={verificandoLocal}
                sx={{ mt: 3, mb: 2, paddingTop: 2, paddingBottom: 2 }}
                onClick={handelEntrar}
              >
                {verificandoLocal ? "Verificando localização..." : "Entrar"}
              </Button>
            </Box>
          </Box>
        </ThemeProvider>
      </Container>
    </>
  );
}

export default Formlogin;