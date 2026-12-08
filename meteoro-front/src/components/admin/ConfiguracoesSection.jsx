import React from "react";
import Paper from "@mui/material/Paper";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Divider from "@mui/material/Divider";
import FormControlLabel from "@mui/material/FormControlLabel";
import Checkbox from "@mui/material/Checkbox";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import IconButton from "@mui/material/IconButton";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import { OPCOES_DIAS_SEMANA } from "../../utils/adminHelpers";

function ConfiguracoesSection({
  formLocalRef,
  expedienteAtivoResumo,
  diasFuncionamento,
  horaInicioFunc,
  horaFimFunc,
  salvandoFuncionamento,
  onToggleDiaFuncionamento,
  onChangeHoraInicio,
  onChangeHoraFim,
  onAplicarPresetExpediente,
  onSalvarFuncionamento,
  locaisPermitidos,
  locaisAtivosCount,
  editandoLocalId,
  nomeLocalForm,
  latLocalForm,
  lngLocalForm,
  raioLocalForm,
  ativoLocalForm,
  salvandoLocal,
  excluindoLocalId,
  capturandoGpsLocal,
  onChangeNomeLocal,
  onChangeLatLocal,
  onChangeLngLocal,
  onChangeRaioLocal,
  onChangeAtivoLocal,
  onCapturarGpsLocal,
  onLimparFormularioLocal,
  onSalvarLocal,
  onIniciarEdicaoLocal,
  onExcluirLocal,
  tempoMinimoAtivo,
  tempoMinimoMinutos,
  salvandoMinimoPonto,
  onChangeTempoMinimoMinutos,
  onSalvarMinimoPonto,
}) {
  return (
    <>
      {/* Dias e Horário de Funcionamento da EJ */}
      <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, mb: 3 }}>
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            justifyContent: "space-between",
            alignItems: { xs: "flex-start", sm: "center" },
            gap: 1,
            mb: 1,
          }}
        >
          <Typography variant="h6" fontWeight={600}>
            Dias e Horário de Funcionamento da EJ
          </Typography>
          <Chip label={expedienteAtivoResumo} color="primary" size="small" />
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Defina em quais dias da semana e em qual faixa de horário (Brasília) a EJ funciona para abertura de ponto e encerramento automático de pontos esquecidos.
        </Typography>

        <Box component="form" onSubmit={onSalvarFuncionamento}>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12}>
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.75, fontWeight: 600 }}>
                Dias da semana em que a EJ funciona
              </Typography>
              <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                {OPCOES_DIAS_SEMANA.map((dia) => {
                  const selecionado = diasFuncionamento.includes(dia.valor);
                  return (
                    <Button
                      key={dia.valor}
                      type="button"
                      size="small"
                      variant={selecionado ? "contained" : "outlined"}
                      color={selecionado ? "primary" : "inherit"}
                      disabled={salvandoFuncionamento}
                      onClick={() => onToggleDiaFuncionamento(dia.valor)}
                      sx={{ minWidth: 52, fontWeight: selecionado ? 700 : 500 }}
                    >
                      {dia.rotulo}
                    </Button>
                  );
                })}
              </Stack>
            </Grid>

            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                size="small"
                type="time"
                label="Início do funcionamento"
                InputLabelProps={{ shrink: true }}
                value={horaInicioFunc}
                disabled={salvandoFuncionamento}
                onChange={(e) => onChangeHoraInicio(e.target.value)}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                size="small"
                type="time"
                label="Fim do funcionamento"
                InputLabelProps={{ shrink: true }}
                value={horaFimFunc}
                disabled={salvandoFuncionamento}
                onChange={(e) => onChangeHoraFim(e.target.value)}
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Button
                  type="button"
                  size="small"
                  variant="outlined"
                  disabled={salvandoFuncionamento}
                  onClick={() => onAplicarPresetExpediente([1, 2, 3, 4, 5], "07:00", "19:00")}
                >
                  Seg–Sex 07h–19h
                </Button>
                <Button
                  type="button"
                  size="small"
                  variant="outlined"
                  disabled={salvandoFuncionamento}
                  onClick={() => onAplicarPresetExpediente([1, 2, 3, 4, 5, 6], "08:00", "18:00")}
                >
                  Seg–Sáb 08h–18h
                </Button>
              </Stack>
            </Grid>
            <Grid item xs={12} md={3}>
              <Button
                type="submit"
                fullWidth
                variant="contained"
                color="primary"
                disabled={salvandoFuncionamento}
                sx={{ minHeight: 40 }}
              >
                {salvandoFuncionamento ? "Salvando..." : "Salvar Funcionamento"}
              </Button>
            </Grid>
          </Grid>
        </Box>
      </Paper>

      {/* Gerenciamento de Coordenadas e Locais Aceitos */}
      <Paper ref={formLocalRef} elevation={2} sx={{ p: { xs: 2, md: 3 }, mb: 3 }}>
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            justifyContent: "space-between",
            alignItems: { xs: "flex-start", sm: "center" },
            gap: 1,
            mb: 1,
          }}
        >
          <Typography variant="h6" fontWeight={600}>
            {editandoLocalId
              ? `Editar Local Aceito (ID #${editandoLocalId})`
              : "Locais e Coordenadas Aceitas para o Ponto"}
          </Typography>
          <Chip
            label={`${locaisAtivosCount} ativo(s) / ${locaisPermitidos.length} cadastrado(s)`}
            color={locaisAtivosCount > 0 ? "success" : "warning"}
            size="small"
          />
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Cadastre, edite ou exclua locais aceitos. O membro poderá abrir ou fechar o ponto se estiver dentro do raio de <strong>qualquer local ativo</strong>.
        </Typography>

        <Box component="form" onSubmit={onSalvarLocal}>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} sm={6} md={4}>
              <TextField
                fullWidth
                size="small"
                label="Nome do Local"
                placeholder="Ex.: Sede CEFET-MG, Sala de Reunião..."
                value={nomeLocalForm}
                disabled={salvandoLocal}
                onChange={(e) => onChangeNomeLocal(e.target.value)}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                size="small"
                label="Latitude"
                placeholder="-21.5330000"
                value={latLocalForm}
                disabled={salvandoLocal}
                onChange={(e) => onChangeLatLocal(e.target.value)}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                size="small"
                label="Longitude"
                placeholder="-42.6350000"
                value={lngLocalForm}
                disabled={salvandoLocal}
                onChange={(e) => onChangeLngLocal(e.target.value)}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Raio (m)"
                value={raioLocalForm}
                disabled={salvandoLocal}
                onChange={(e) => onChangeRaioLocal(e.target.value)}
                inputProps={{ min: 10, max: 10000, step: 5 }}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={ativoLocalForm}
                    disabled={salvandoLocal}
                    onChange={(e) => onChangeAtivoLocal(e.target.checked)}
                  />
                }
                label="Local ativo para ponto"
              />
            </Grid>
            <Grid item xs={12} sm={6} md={4}>
              <Button
                type="button"
                variant="outlined"
                color="primary"
                startIcon={<MyLocationIcon fontSize="small" />}
                disabled={salvandoLocal || capturandoGpsLocal}
                onClick={onCapturarGpsLocal}
                fullWidth
              >
                {capturandoGpsLocal ? "Obtendo GPS..." : "Usar minha localização atual"}
              </Button>
            </Grid>
            <Grid item xs={12} md={5}>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={1}
                justifyContent={{ xs: "stretch", md: "flex-end" }}
              >
                {editandoLocalId && (
                  <Button
                    type="button"
                    variant="outlined"
                    color="inherit"
                    disabled={salvandoLocal}
                    onClick={onLimparFormularioLocal}
                    fullWidth
                  >
                    Cancelar
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="contained"
                  color="primary"
                  disabled={salvandoLocal}
                  fullWidth
                >
                  {salvandoLocal
                    ? "Salvando..."
                    : editandoLocalId
                      ? "Salvar Coordenada"
                      : "Adicionar Coordenada"}
                </Button>
              </Stack>
            </Grid>
          </Grid>
        </Box>

        <Divider sx={{ my: 2.5 }} />

        <Stack
          spacing={1.5}
          sx={{
            display: { xs: "flex", md: "none" },
            maxHeight: 420,
            overflowY: "auto",
            pr: 0.5,
          }}
        >
          {locaisPermitidos.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 2, textAlign: "center" }}>
              <Typography variant="body2" color="text.secondary">
                Nenhuma coordenada cadastrada.
              </Typography>
            </Paper>
          ) : (
            locaisPermitidos.map((local) => {
              const ativo = Number(local.Ativo) === 1;
              const podeAlterar = Number(local.Id) > 0;
              return (
                <Paper key={local.Id} variant="outlined" sx={{ p: 2, flexShrink: 0 }}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1 }}>
                    <Box>
                      <Typography variant="subtitle2" fontWeight={700}>
                        {local.Nome}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block">
                        Lat: {local.Latitude} · Lng: {local.Longitude} · Raio: <strong>{local.RaioMetros}m</strong>
                      </Typography>
                    </Box>
                    <Chip
                      label={ativo ? "Ativo" : "Inativo"}
                      color={ativo ? "success" : "default"}
                      size="small"
                    />
                  </Box>
                  {podeAlterar && (
                    <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                      <Button
                        size="small"
                        variant="outlined"
                        color="primary"
                        startIcon={<EditOutlinedIcon fontSize="small" />}
                        disabled={salvandoLocal || excluindoLocalId === local.Id}
                        onClick={() => onIniciarEdicaoLocal(local)}
                        fullWidth
                      >
                        Editar
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        startIcon={<DeleteOutlineIcon fontSize="small" />}
                        disabled={salvandoLocal || excluindoLocalId === local.Id}
                        onClick={() => onExcluirLocal(local)}
                        fullWidth
                      >
                        Excluir
                      </Button>
                    </Stack>
                  )}
                </Paper>
              );
            })
          )}
        </Stack>

        <TableContainer
          sx={{
            display: { xs: "none", md: "block" },
            maxHeight: 420,
            overflowY: "auto",
            overflowX: "auto",
          }}
        >
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell><strong>Local</strong></TableCell>
                <TableCell><strong>Latitude</strong></TableCell>
                <TableCell><strong>Longitude</strong></TableCell>
                <TableCell><strong>Raio</strong></TableCell>
                <TableCell><strong>Status</strong></TableCell>
                <TableCell align="right"><strong>Ações</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {locaisPermitidos.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 2.5 }}>
                    Nenhuma coordenada cadastrada.
                  </TableCell>
                </TableRow>
              ) : (
                locaisPermitidos.map((local) => {
                  const ativo = Number(local.Ativo) === 1;
                  const podeAlterar = Number(local.Id) > 0;
                  return (
                    <TableRow key={local.Id}>
                      <TableCell>{local.Nome}</TableCell>
                      <TableCell>{local.Latitude}</TableCell>
                      <TableCell>{local.Longitude}</TableCell>
                      <TableCell>{local.RaioMetros} m</TableCell>
                      <TableCell>
                        <Chip
                          label={ativo ? "Ativo" : "Inativo"}
                          color={ativo ? "success" : "default"}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="right">
                        {podeAlterar ? (
                          <>
                            <IconButton
                              size="small"
                              color="primary"
                              disabled={salvandoLocal || excluindoLocalId === local.Id}
                              onClick={() => onIniciarEdicaoLocal(local)}
                              title="Editar coordenada"
                            >
                              <EditOutlinedIcon fontSize="small" />
                            </IconButton>
                            <IconButton
                              size="small"
                              color="error"
                              disabled={salvandoLocal || excluindoLocalId === local.Id}
                              onClick={() => onExcluirLocal(local)}
                              title="Excluir coordenada"
                            >
                              <DeleteOutlineIcon fontSize="small" />
                            </IconButton>
                          </>
                        ) : (
                          <Typography variant="caption" color="text.secondary">
                            Padrão
                          </Typography>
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

      {/* Controle de Tempo Mínimo de Ponto */}
      <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, mb: 3 }}>
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            justifyContent: "space-between",
            alignItems: { xs: "flex-start", sm: "center" },
            gap: 1,
            mb: 1,
          }}
        >
          <Typography variant="h6" fontWeight={600}>
            Tempo Mínimo de Ponto para Contabilizar Horas
          </Typography>
          <Chip
            label={`Atual: ${tempoMinimoAtivo} min`}
            color={tempoMinimoAtivo > 0 ? "primary" : "default"}
            size="small"
          />
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Se o membro tentar fechar o ponto antes desse tempo, receberá o aviso para fechar sem contabilizar horas ou continuar com o ponto aberto. Use 0 para desativar o mínimo.
        </Typography>
        <Box component="form" onSubmit={onSalvarMinimoPonto}>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} sm={4} md={3}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Mínimo (minutos)"
                value={tempoMinimoMinutos}
                disabled={salvandoMinimoPonto}
                onChange={(e) => onChangeTempoMinimoMinutos(e.target.value)}
                inputProps={{ min: 0, max: 240, step: 1 }}
              />
            </Grid>
            <Grid item xs={12} sm={8} md={6}>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                {["0", "15", "30", "60"].map((preset) => (
                  <Button
                    key={preset}
                    type="button"
                    size="small"
                    variant="outlined"
                    disabled={salvandoMinimoPonto}
                    onClick={() => onChangeTempoMinimoMinutos(preset)}
                  >
                    {preset} min
                  </Button>
                ))}
              </Stack>
            </Grid>
            <Grid item xs={12} md={3}>
              <Button
                type="submit"
                fullWidth
                variant="contained"
                color="primary"
                disabled={salvandoMinimoPonto}
                sx={{ minHeight: 40 }}
              >
                {salvandoMinimoPonto ? "Salvando..." : "Salvar Mínimo"}
              </Button>
            </Grid>
          </Grid>
        </Box>
      </Paper>
    </>
  );
}

export default ConfiguracoesSection;