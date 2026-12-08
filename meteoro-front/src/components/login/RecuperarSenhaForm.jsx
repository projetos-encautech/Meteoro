import React from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";

function RecuperarSenhaForm({
  modo,
  emailReset,
  codigoReset,
  novaSenha,
  mostrarNovaSenha,
  enviandoReset,
  onChangeEmailReset,
  onChangeCodigoReset,
  onChangeNovaSenha,
  onToggleMostrarNovaSenha,
  onSubmitSolicitar,
  onSubmitRedefinir,
  onTrocarModo,
}) {
  if (modo === "solicitar") {
    return (
      <Box component="form" onSubmit={onSubmitSolicitar} noValidate sx={{ width: "100%" }}>
        <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>
          Enviar código por e-mail
        </Typography>
        <TextField
          margin="normal"
          type="email"
          required
          fullWidth
          autoComplete="email"
          label="Seu e-mail (@encautech.com)"
          value={emailReset}
          disabled={enviandoReset}
          onChange={(e) => onChangeEmailReset(e.target.value)}
        />
        <Button
          type="submit"
          color="primary"
          fullWidth
          variant="contained"
          disabled={enviandoReset}
          sx={{ mt: 2, mb: 1.5, py: 1.4, fontWeight: 700 }}
        >
          {enviandoReset ? "Enviando..." : "Enviar código"}
        </Button>
        <Box sx={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 1, mt: 1 }}>
          <Link
            component="button"
            type="button"
            variant="body2"
            disabled={enviandoReset}
            onClick={() => onTrocarModo("confirmar")}
          >
            Já tenho o código
          </Link>
          <Link
            component="button"
            type="button"
            variant="body2"
            disabled={enviandoReset}
            onClick={() => onTrocarModo("login")}
          >
            Voltar ao login
          </Link>
        </Box>
      </Box>
    );
  }

  return (
    <Box component="form" onSubmit={onSubmitRedefinir} noValidate sx={{ width: "100%" }}>
      <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>
        Confirmar código e nova senha
      </Typography>
      <TextField
        margin="normal"
        type="email"
        required
        fullWidth
        autoComplete="email"
        label="Email"
        value={emailReset}
        disabled={enviandoReset}
        onChange={(e) => onChangeEmailReset(e.target.value)}
      />
      <TextField
        margin="normal"
        type="text"
        required
        fullWidth
        label="Código de 6 dígitos"
        value={codigoReset}
        disabled={enviandoReset}
        onChange={(e) => onChangeCodigoReset(e.target.value.replace(/\D/g, "").slice(0, 6))}
        inputProps={{ inputMode: "numeric", pattern: "[0-9]*", maxLength: 6 }}
      />
      <TextField
        margin="normal"
        type={mostrarNovaSenha ? "text" : "password"}
        required
        fullWidth
        autoComplete="new-password"
        label="Nova senha"
        helperText="Mínimo de 6 caracteres"
        value={novaSenha}
        disabled={enviandoReset}
        onChange={(e) => onChangeNovaSenha(e.target.value)}
        InputProps={{
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                aria-label="Alternar visibilidade da nova senha"
                onClick={onToggleMostrarNovaSenha}
                edge="end"
                disabled={enviandoReset}
              >
                {mostrarNovaSenha ? <VisibilityOff /> : <Visibility />}
              </IconButton>
            </InputAdornment>
          ),
        }}
      />
      <Button
        type="submit"
        color="primary"
        fullWidth
        variant="contained"
        disabled={enviandoReset}
        sx={{ mt: 2, mb: 1.5, py: 1.4, fontWeight: 700 }}
      >
        {enviandoReset ? "Salvando..." : "Salvar nova senha"}
      </Button>
      <Box sx={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 1, mt: 1 }}>
        <Link
          component="button"
          type="button"
          variant="body2"
          disabled={enviandoReset}
          onClick={() => onTrocarModo("solicitar")}
        >
          Reenviar código
        </Link>
        <Link
          component="button"
          type="button"
          variant="body2"
          disabled={enviandoReset}
          onClick={() => onTrocarModo("login")}
        >
          Voltar ao login
        </Link>
      </Box>
    </Box>
  );
}

export default RecuperarSenhaForm;