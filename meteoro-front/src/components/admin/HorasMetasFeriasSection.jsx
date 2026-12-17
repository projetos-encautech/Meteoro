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
import MenuItem from "@mui/material/MenuItem";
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
import { formatarDataISO } from "../../utils/adminHelpers";

const ANO_MIN = 1900;
const ANO_MAX = 2100;
const VALOR_FERIAS_COLETIVAS = "__COLETIVO__";

function formatarMascaraBR(valor) {
  const digitos = String(valor ?? "").replace(/\D/g, "").slice(0, 8);
  const dia = digitos.slice(0, 2);
  const mes = digitos.slice(2, 4);
  const ano = digitos.slice(4, 8);

  if (digitos.length <= 2) return dia;
  if (digitos.length <= 4) return `${dia}/${mes}`;
  return `${dia}/${mes}/${ano}`;
}

function isoParaBr(valor) {
  const texto = String(valor ?? "").trim();
  const matchISO = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (matchISO) {
    return `${matchISO[3]}/${matchISO[2]}/${matchISO[1]}`;
  }
  return formatarMascaraBR(texto);
}

function brParaIso(dataBR) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(dataBR || "").trim());
  if (!match) return "";

  const [, diaStr, mesStr, anoStr] = match;
  const dia = Number(diaStr);
  const mes = Number(mesStr);
  const ano = Number(anoStr);

  if (ano < ANO_MIN || ano > ANO_MAX) return "";
  if (mes < 1 || mes > 12) return "";

  const ultimoDiaMes = new Date(ano, mes, 0).getDate();
  if (dia < 1 || dia > ultimoDiaMes) return "";

  return `${anoStr}-${mesStr}-${diaStr}`;
}

function validarDataBR(dataBR) {
  const limpo = String(dataBR || "").trim();
  if (!limpo) return "";
  if (limpo.length < 10) return "Use o formato dd/mm/aaaa";

  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(limpo);
  if (!match) return "Data inválida (dd/mm/aaaa)";

  const dia = Number(match[1]);
  const mes = Number(match[2]);
  const ano = Number(match[3]);

  if (ano < ANO_MIN || ano > ANO_MAX) {
    return `Ano deve estar entre ${ANO_MIN} e ${ANO_MAX}`;
  }
  if (mes < 1 || mes > 12) {
    return "Mês deve estar entre 01 e 12";
  }

  const ultimoDiaMes = new Date(ano, mes, 0).getDate();
  if (dia < 1 || dia > ultimoDiaMes) {
    return "Dia inválido para o mês informado";
  }

  return "";
}

function CampoDataBR({
  label,
  value,
  disabled,
  onChange,
  helperTextPadrao = "Formato dd/mm/aaaa",
}) {
  const textoBR = isoParaBr(value);
  const erroValidacao = validarDataBR(textoBR);

  return (
    <TextField
      fullWidth
      size="small"
      type="text"
      inputMode="numeric"
      label={label}
      placeholder="dd/mm/aaaa"
      InputLabelProps={{ shrink: true }}
      value={textoBR}
      disabled={disabled}
      error={Boolean(erroValidacao)}
      helperText={erroValidacao || helperTextPadrao}
      onChange={(e) => {
        const mascarado = formatarMascaraBR(e?.target?.value ?? "");
        const iso = brParaIso(mascarado);
        onChange(iso || mascarado);
      }}
    />
  );
}

function HorasMetasFeriasSection({
  registrosDia = [],
  pontosAbertosCount = 0,
  contabilizarAoFechar = false,
  onChangeContabilizarAoFechar,
  membros = [],
  usuarioSelecionadoId = "",
  modoAjuste = "somar",
  horasAjuste = "",
  salvandoHoras = false,
  zerandoHoras = false,
  bloqueadoHoras = false,
  onChangeUsuarioSelecionado,
  onChangeModoAjuste,
  onChangeHorasAjuste,
  onAjustarHoras,
  onZerarHoras,
  semanaInicio = "",
  metaHorasSemana = "4",
  motivoSemana = "",
  salvandoSemana = false,
  removendoSemanaInicio = null,
  semanasConfiguradas = [],
  onChangeSemanaInicio,
  onChangeMetaHorasSemana,
  onChangeMotivoSemana,
  onConfigurarSemana,
  onRemoverSemana,
  usuarioFeriasId = "",
  dataInicioFerias = "",
  dataFimFerias = "",
  descricaoFerias = "",
  salvandoFerias = false,
  removendoFeriasId = null,
  periodosFerias = [],
  onChangeUsuarioFerias,
  onChangeDataInicioFerias,
  onChangeDataFimFerias,
  onChangeDescricaoFerias,
  onCadastrarFerias,
  onRemoverFerias,
}) {
  const listaRegistrosDia = Array.isArray(registrosDia) ? registrosDia : [];
  const listaMembros = Array.isArray(membros) ? membros : [];
  const listaSemanas = Array.isArray(semanasConfiguradas) ? semanasConfiguradas : [];
  const listaFerias = Array.isArray(periodosFerias) ? periodosFerias : [];

  const valorAbrangenciaSelect =
    usuarioFeriasId === undefined || usuarioFeriasId === null || String(usuarioFeriasId) === ""
      ? VALOR_FERIAS_COLETIVAS
      : String(usuarioFeriasId);

  const handleChangeAbrangencia = (e) => {
    const proximoValor = String(e?.target?.value ?? "");
    if (proximoValor === VALOR_FERIAS_COLETIVAS || proximoValor === "") {
      onChangeUsuarioFerias("");
      return;
    }
    onChangeUsuarioFerias(proximoValor);
  };

  return (
    <>
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={5}>
          <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, height: "100%" }}>
            <Typography variant="h6" fontWeight={600} sx={{ mb: 1 }}>
              Resumo de Hoje
            </Typography>
            <Divider sx={{ mb: 2 }} />
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
              <Chip
                label={`Registros hoje: ${listaRegistrosDia.length}`}
                color="primary"
                variant="outlined"
              />
              <Chip
                label={`Pontos abertos: ${pontosAbertosCount}`}
                color={pontosAbertosCount > 0 ? "warning" : "success"}
              />
            </Stack>
            <FormControlLabel
              control={
                <Checkbox
                  checked={Boolean(contabilizarAoFechar)}
                  disabled={zerandoHoras}
                  onChange={(e) => onChangeContabilizarAoFechar(e.target.checked)}
                />
              }
              label="Contabilizar horas até agora ao encerrar ponto manualmente"
            />
            <Typography variant="caption" color="text.secondary" display="block">
              Desmarcado: encerra o ponto sem somar horas no ranking (recomendado para pontos esquecidos).
            </Typography>
          </Paper>
        </Grid>

        <Grid item xs={12} md={7}>
          <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, height: "100%" }}>
            <Typography variant="h6" fontWeight={600} sx={{ mb: 1 }}>
              Ajuste e Reset de Horas
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 2 }}>
              Zerar horas define o saldo em 00:00:00, atualiza o marco de contagem semanal e remove registros de Horarios com mais de 15 dias para liberar espaço no banco.
            </Typography>
            <Divider sx={{ mb: 2 }} />
            <Box component="form" onSubmit={onAjustarHoras}>
              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    label="Membro"
                    value={usuarioSelecionadoId ?? ""}
                    disabled={bloqueadoHoras}
                    onChange={(e) => onChangeUsuarioSelecionado(e.target.value)}
                  >
                    {listaMembros.map((m) => (
                      <MenuItem key={m.Id} value={String(m.Id)}>
                        {m.Nome} ({m.Cargo}) — Total atual: {m.horas || "00:00:00"}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={5}>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    label="Operação"
                    value={modoAjuste}
                    disabled={bloqueadoHoras}
                    onChange={(e) => onChangeModoAjuste(e.target.value)}
                  >
                    <MenuItem value="somar">Somar ao total (+)</MenuItem>
                    <MenuItem value="definir">Substituir total (=)</MenuItem>
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Tempo (HH:MM:SS)"
                    placeholder="01:30:00"
                    value={horasAjuste}
                    disabled={bloqueadoHoras}
                    onChange={(e) => onChangeHorasAjuste(e.target.value)}
                  />
                </Grid>
                <Grid item xs={12} sm={3}>
                  <Button
                    type="submit"
                    fullWidth
                    variant="contained"
                    color="secondary"
                    disabled={bloqueadoHoras}
                    sx={{ minHeight: 40 }}
                  >
                    {salvandoHoras ? "Salvando..." : "Aplicar"}
                  </Button>
                </Grid>
                <Grid item xs={12}>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    <Button
                      type="button"
                      size="small"
                      variant="text"
                      disabled={bloqueadoHoras}
                      onClick={() => onChangeHorasAjuste("00:30:00")}
                    >
                      +30 min
                    </Button>
                    <Button
                      type="button"
                      size="small"
                      variant="text"
                      disabled={bloqueadoHoras}
                      onClick={() => onChangeHorasAjuste("01:00:00")}
                    >
                      +1h
                    </Button>
                    <Button
                      type="button"
                      size="small"
                      variant="text"
                      disabled={bloqueadoHoras}
                      onClick={() => onChangeHorasAjuste("02:00:00")}
                    >
                      +2h
                    </Button>
                    <Button
                      type="button"
                      size="small"
                      variant="text"
                      color="inherit"
                      disabled={bloqueadoHoras}
                      onClick={() => onChangeHorasAjuste("00:00:00")}
                    >
                      Limpar tempo
                    </Button>
                  </Stack>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Button
                    type="button"
                    fullWidth
                    variant="outlined"
                    color="error"
                    disabled={bloqueadoHoras || !usuarioSelecionadoId}
                    onClick={() => onZerarHoras(true)}
                  >
                    {zerandoHoras ? "Zerando..." : "Zerar Horas do Membro"}
                  </Button>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Button
                    type="button"
                    fullWidth
                    variant="contained"
                    color="error"
                    disabled={bloqueadoHoras}
                    onClick={() => onZerarHoras(false)}
                  >
                    {zerandoHoras ? "Zerando..." : "Zerar Horas de Todos"}
                  </Button>
                </Grid>
              </Grid>
            </Box>
          </Paper>
        </Grid>
      </Grid>

      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={6}>
          <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, height: "100%" }}>
            <Typography variant="h6" fontWeight={600} sx={{ mb: 1 }}>
              Meta Semanal (0h a 4h)
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Ajuste a meta da semana para qualquer motivo (provas, eventos, recesso, feriado etc.). Padrão: 4h.
            </Typography>
            <Box component="form" onSubmit={onConfigurarSemana}>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <CampoDataBR
                    label="Segunda-feira da Semana"
                    value={semanaInicio ?? ""}
                    disabled={salvandoSemana}
                    onChange={onChangeSemanaInicio}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    label="Meta da Semana"
                    value={metaHorasSemana}
                    disabled={salvandoSemana}
                    onChange={(e) => onChangeMetaHorasSemana(e.target.value)}
                  >
                    <MenuItem value="0">0h (Meta zero)</MenuItem>
                    <MenuItem value="1">1h</MenuItem>
                    <MenuItem value="2">2h</MenuItem>
                    <MenuItem value="3">3h</MenuItem>
                    <MenuItem value="4">4h (Padrão)</MenuItem>
                  </TextField>
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Motivo / Observação (opcional)"
                    placeholder="Ex.: Semana de provas, Hackathon, Recesso..."
                    value={motivoSemana ?? ""}
                    disabled={salvandoSemana}
                    onChange={(e) => onChangeMotivoSemana(e.target.value)}
                  />
                </Grid>
                <Grid item xs={12}>
                  <Button
                    type="submit"
                    fullWidth
                    variant="contained"
                    color="primary"
                    disabled={salvandoSemana}
                  >
                    {salvandoSemana ? "Salvando..." : "Salvar Meta da Semana"}
                  </Button>
                </Grid>
              </Grid>
            </Box>

            {listaSemanas.length > 0 && (
              <Box sx={{ mt: 2 }}>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  Semanas Configuradas ({listaSemanas.length})
                </Typography>
                <TableContainer sx={{ maxHeight: 260, overflowY: "auto", overflowX: "auto" }}>
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell><strong>Início</strong></TableCell>
                        <TableCell><strong>Meta</strong></TableCell>
                        <TableCell><strong>Motivo</strong></TableCell>
                        <TableCell align="right"><strong>Ação</strong></TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {listaSemanas.map((sem) => {
                        const chaveSemana = String(sem.semana_inicio || "").slice(0, 10);
                        return (
                          <TableRow key={chaveSemana || String(sem.semana_inicio)}>
                            <TableCell>{formatarDataISO(sem.semana_inicio)}</TableCell>
                            <TableCell>
                              <Chip label={`${sem.meta_horas}h`} size="small" color="primary" />
                            </TableCell>
                            <TableCell>{sem.motivo || "-"}</TableCell>
                            <TableCell align="right">
                              <IconButton
                                size="small"
                                color="error"
                                disabled={removendoSemanaInicio === chaveSemana}
                                onClick={() => onRemoverSemana && onRemoverSemana(chaveSemana)}
                              >
                                <DeleteOutlineIcon fontSize="small" />
                              </IconButton>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            )}
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, height: "100%" }}>
            <Typography variant="h6" fontWeight={600} sx={{ mb: 1 }}>
              Períodos de Férias (Meta 0h)
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Cadastre férias coletivas (todos os membros) ou individuais (meta 0h durante o período).
            </Typography>
            <Box component="form" onSubmit={onCadastrarFerias}>
              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    label="Abrangência"
                    value={valorAbrangenciaSelect}
                    disabled={salvandoFerias}
                    onChange={handleChangeAbrangencia}
                  >
                    <MenuItem value={VALOR_FERIAS_COLETIVAS}>
                      Férias Coletivas (Todos os membros)
                    </MenuItem>
                    {listaMembros.map((m) => (
                      <MenuItem key={m.Id} value={String(m.Id)}>
                        Individual: {m.Nome} ({m.Cargo})
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <CampoDataBR
                    label="Data Início"
                    value={dataInicioFerias ?? ""}
                    disabled={salvandoFerias}
                    onChange={onChangeDataInicioFerias}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <CampoDataBR
                    label="Data Fim"
                    value={dataFimFerias ?? ""}
                    disabled={salvandoFerias}
                    onChange={onChangeDataFimFerias}
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Descrição"
                    placeholder="Ex.: Férias acadêmicas, Recesso de fim de ano..."
                    value={descricaoFerias ?? ""}
                    disabled={salvandoFerias}
                    onChange={(e) => onChangeDescricaoFerias(e.target.value)}
                  />
                </Grid>
                <Grid item xs={12}>
                  <Button
                    type="submit"
                    fullWidth
                    variant="contained"
                    color="secondary"
                    disabled={salvandoFerias}
                  >
                    {salvandoFerias ? "Cadastrando..." : "Cadastrar Período de Férias"}
                  </Button>
                </Grid>
              </Grid>
            </Box>

            {listaFerias.length > 0 && (
              <Box sx={{ mt: 2 }}>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  Períodos Cadastrados ({listaFerias.length})
                </Typography>
                <TableContainer
                  sx={{
                    maxHeight: 280,
                    overflowY: "auto",
                    overflowX: "auto",
                  }}
                >
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell><strong>Membro</strong></TableCell>
                        <TableCell><strong>Período</strong></TableCell>
                        <TableCell><strong>Descrição</strong></TableCell>
                        <TableCell align="right"><strong>Ação</strong></TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {listaFerias.map((pf) => (
                        <TableRow key={pf.Id}>
                          <TableCell>{pf.NomeUsuario || "Coletivo"}</TableCell>
                          <TableCell>
                            {formatarDataISO(pf.data_inicio)} a {formatarDataISO(pf.data_fim)}
                          </TableCell>
                          <TableCell>{pf.descricao || "Férias"}</TableCell>
                          <TableCell align="right">
                            <IconButton
                              size="small"
                              color="error"
                              disabled={removendoFeriasId === pf.Id}
                              onClick={() => onRemoverFerias(pf.Id)}
                            >
                              <DeleteOutlineIcon fontSize="small" />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            )}
          </Paper>
        </Grid>
      </Grid>
    </>
  );
}

export default HorasMetasFeriasSection;