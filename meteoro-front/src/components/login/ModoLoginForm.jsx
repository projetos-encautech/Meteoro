import React from "react";
import Box from "@mui/material/Box";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";

function ModoLoginForm({
  email,
  senha,
  mostrarSenha,
  autenticando,
  onChangeEmail,
  onChangeSenha,
  onToggleMostrarSenha,
  onSubmit,
  onTrocarModo,
}) {
  return (
    <Box component="form" onSubmit={onSubmit} noValidate sx={{ width: "100%" }}>
      <TextField
        margin="normal"
        type="email"
        required
        fullWidth
        id="Email"
        label="Email"
        name="Email"
        autoComplete="email"
        placeholder="nome@encautech.com"
        value={email}
        disabled={autenticando}
        onChange={(e) => onChangeEmail(e.target.value)}
      />
      <TextField
        margin="normal"
        name="Senha"
        type={mostrarSenha ? "text" : "password"}
        required
        fullWidth
        id="Senha"
        label="Senha"
        autoComplete="current-password"
        value={senha}
        disabled={autenticando}
        onChange={(e) => onChangeSenha(e.target.value)}
        InputProps={{
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                aria-label="Alternar visibilidade da senha"
                onClick={onToggleMostrarSenha}
                edge="end"
                disabled={autenticando}
              >
                {mostrarSenha ? <VisibilityOff /> : <Visibility />}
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
        disabled={autenticando}
        sx={{ mt: 2.5, mb: 1.5, py: 1.4, fontWeight: 700 }}
      >
        {autenticando ? "Entrando..." : "Entrar"}
      </Button>

      <Box sx={{ textAlign: "center", mt: 1 }}>
        <Link
          component="button"
          type="button"
          variant="body2"
          disabled={autenticando}
          onClick={() => onTrocarModo("solicitar")}
        >
          Trocar / esqueci minha senha
        </Link>
      </Box>
    </Box>
  );
}

export default ModoLoginForm;