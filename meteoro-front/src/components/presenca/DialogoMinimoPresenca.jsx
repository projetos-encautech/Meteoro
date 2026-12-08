import React from "react";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogActions from "@mui/material/DialogActions";
import { formatarMinutosSegundos } from "../../utils/presencaHelpers";

function DialogoMinimoPresenca({
  open,
  segundosDecorridos,
  minimoMinutos,
  encerrandoProprioPonto,
  onContinuarAberto,
  onConfirmarFecharSemHoras,
}) {
  const minimoSegundos = minimoMinutos * 60;
  const tempoDecorridoTexto = formatarMinutosSegundos(segundosDecorridos);
  const tempoRestanteTexto = formatarMinutosSegundos(
    Math.max(0, minimoSegundos - segundosDecorridos)
  );

  return (
    <Dialog
      open={open}
      onClose={onContinuarAberto}
      maxWidth="xs"
      fullWidth
    >
      <DialogTitle sx={{ fontWeight: 700, color: "#4d4b5f" }}>
        Ponto com menos de {minimoMinutos} minuto(s)
      </DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ color: "#333" }}>
          Seu ponto está aberto há <strong>{tempoDecorridoTexto}</strong> (faltam{" "}
          <strong>{tempoRestanteTexto}</strong> para atingir o mínimo de{" "}
          <strong>{minimoMinutos} minuto(s)</strong>).
          <br />
          <br />
          Se fechar agora, o registro será encerrado <strong>sem contabilizar as horas</strong>. O que você deseja fazer?
        </DialogContentText>
      </DialogContent>
      <DialogActions sx={{ flexDirection: "column", gap: 1, px: 3, pb: 2.5 }}>
        <Button
          type="button"
          variant="contained"
          color="secondary"
          fullWidth
          disabled={encerrandoProprioPonto}
          onClick={onConfirmarFecharSemHoras}
          sx={{ fontWeight: 700 }}
        >
          Fechar o ponto e não contabilizar as horas
        </Button>
        <Button
          type="button"
          variant="outlined"
          color="primary"
          fullWidth
          disabled={encerrandoProprioPonto}
          onClick={onContinuarAberto}
          sx={{ fontWeight: 700 }}
        >
          Continuar com o ponto aberto
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default DialogoMinimoPresenca;