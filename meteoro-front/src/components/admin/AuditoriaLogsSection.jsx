import React from "react";
import Paper from "@mui/material/Paper";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import SearchIcon from "@mui/icons-material/Search";
import ClearIcon from "@mui/icons-material/Clear";
import {
  formatarDataHoraBrasilia,
  formatarDetalhesLog,
  corStatusLog,
} from "../../utils/adminHelpers";

function AuditoriaLogsSection({
  filtroStatusPonto,
  buscaPonto,
  registrosFiltrados,
  fechandoUsuarioId,
  zerandoHoras,
  contabilizarAoFechar,
  onChangeFiltroStatusPonto,
  onChangeBuscaPonto,
  onFecharPonto,
  filtroStatusLog,
  buscaLog,
  logsSistema,
  logsFiltrados,
  onChangeFiltroStatusLog,
  onChangeBuscaLog,
}) {
  return (
    <>
      <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, mb: 3 }}>
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", md: "row" },
            justifyContent: "space-between",
            alignItems: { xs: "stretch", md: "center" },
            gap: 2,
            mb: 2,
          }}
        >
          <Typography variant="h6" fontWeight={600}>
            Registros de Ponto de Hoje (Brasília)
          </Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ xs: "stretch", sm: "center" }}>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={filtroStatusPonto}
              onChange={(_, novoValor) => {
                if (novoValor) onChangeFiltroStatusPonto(novoValor);
              }}
              fullWidth
            >
              <ToggleButton value="todos">Todos</ToggleButton>
              <ToggleButton value="abertos">Abertos</ToggleButton>
              <ToggleButton value="encerrados">Encerrados</ToggleButton>
            </ToggleButtonGroup>
            <TextField
              size="small"
              placeholder="Filtrar membro ou cargo..."
              value={buscaPonto}
              onChange={(e) => onChangeBuscaPonto(e.target.value)}
              sx={{ minWidth: { xs: "100%", sm: 220 } }}
            />
          </Stack>
        </Box>

        <Stack
          spacing={1.5}
          sx={{
            display: { xs: "flex", md: "none" },
            maxHeight: 420,
            overflowY: "auto",
            pr: 0.5,
          }}
        >
          {registrosFiltrados.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 2.5, textAlign: "center" }}>
              <Typography variant="body2" color="text.secondary">
                Nenhum registro encontrado com o filtro atual.
              </Typography>
            </Paper>
          ) : (
            registrosFiltrados.map((reg) => {
              const aberto = !reg.Saida;
              const encerradoAuto = Number(reg.aviso_ponto_aberto_enviado) === 1;

              return (
                <Paper key={reg.HorarioId} variant="outlined" sx={{ p: 2, flexShrink: 0 }}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1 }}>
                    <Box>
                      <Typography variant="subtitle2" fontWeight={700}>
                        {reg.Nome}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block">
                        {reg.Cargo}
                      </Typography>
                    </Box>
                    {aberto ? (
                      <Chip label="Na sede" color="warning" size="small" />
                    ) : encerradoAuto ? (
                      <Chip label="Fechado auto" color="error" size="small" />
                    ) : (
                      <Chip label="Encerrado" color="success" size="small" />
                    )}
                  </Box>
                  <Typography variant="body2" sx={{ mt: 1 }}>
                    <strong>Entrada:</strong> {formatarDataHoraBrasilia(reg.Entrada)}
                  </Typography>
                  <Typography variant="body2">
                    <strong>Saída:</strong> {aberto ? "Em aberto" : formatarDataHoraBrasilia(reg.Saida)}
                  </Typography>
                  <Typography variant="body2">
                    <strong>Total Ranking:</strong> {reg.horas_totais || "00:00:00"}
                  </Typography>
                  {aberto && (
                    <Button
                      size="small"
                      variant="contained"
                      color="secondary"
                      fullWidth
                      sx={{ mt: 1.5 }}
                      disabled={fechandoUsuarioId === String(reg.IdUsuario) || zerandoHoras}
                      onClick={() => onFecharPonto(reg.IdUsuario, contabilizarAoFechar, reg.Nome)}
                    >
                      {fechandoUsuarioId === String(reg.IdUsuario) ? "Fechando..." : "Fechar Ponto"}
                    </Button>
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
                <TableCell><strong>Membro</strong></TableCell>
                <TableCell><strong>Cargo</strong></TableCell>
                <TableCell><strong>Entrada</strong></TableCell>
                <TableCell><strong>Saída</strong></TableCell>
                <TableCell><strong>Status</strong></TableCell>
                <TableCell><strong>Total Ranking</strong></TableCell>
                <TableCell align="right"><strong>Ação</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {registrosFiltrados.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 3 }}>
                    Nenhum registro encontrado com o filtro atual.
                  </TableCell>
                </TableRow>
              ) : (
                registrosFiltrados.map((reg) => {
                  const aberto = !reg.Saida;
                  const encerradoAuto = Number(reg.aviso_ponto_aberto_enviado) === 1;

                  return (
                    <TableRow key={reg.HorarioId}>
                      <TableCell>{reg.Nome}</TableCell>
                      <TableCell>{reg.Cargo}</TableCell>
                      <TableCell>{formatarDataHoraBrasilia(reg.Entrada)}</TableCell>
                      <TableCell>{aberto ? "Em aberto" : formatarDataHoraBrasilia(reg.Saida)}</TableCell>
                      <TableCell>
                        {aberto ? (
                          <Chip label="Na sede" color="warning" size="small" />
                        ) : encerradoAuto ? (
                          <Chip label="Fechado auto" color="error" size="small" />
                        ) : (
                          <Chip label="Encerrado" color="success" size="small" />
                        )}
                      </TableCell>
                      <TableCell>{reg.horas_totais || "00:00:00"}</TableCell>
                      <TableCell align="right">
                        {aberto ? (
                          <Button
                            size="small"
                            variant="contained"
                            color="secondary"
                            disabled={fechandoUsuarioId === String(reg.IdUsuario) || zerandoHoras}
                            onClick={() => onFecharPonto(reg.IdUsuario, contabilizarAoFechar, reg.Nome)}
                          >
                            {fechandoUsuarioId === String(reg.IdUsuario) ? "Fechando..." : "Fechar Ponto"}
                          </Button>
                        ) : (
                          "-"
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

      <Paper elevation={2} sx={{ p: { xs: 2, md: 3 } }}>
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", md: "row" },
            justifyContent: "space-between",
            alignItems: { xs: "stretch", md: "center" },
            gap: 2,
            mb: 2,
          }}
        >
          <Box>
            <Typography variant="h6" fontWeight={600}>
              Logs do Sistema ({logsFiltrados.length}/{logsSistema.length})
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Ordenados do mais recente para o mais antigo (horário de Brasília). Role para ver mais registros.
            </Typography>
          </Box>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={1.5}
            alignItems={{ xs: "stretch", sm: "center" }}
          >
            <ToggleButtonGroup
              size="small"
              exclusive
              value={filtroStatusLog}
              onChange={(_, novoValor) => {
                if (novoValor) onChangeFiltroStatusLog(novoValor);
              }}
              fullWidth
            >
              <ToggleButton value="todos">Todos</ToggleButton>
              <ToggleButton value="sucesso">Sucesso</ToggleButton>
              <ToggleButton value="erro">Erro</ToggleButton>
              <ToggleButton value="outros">Outros</ToggleButton>
            </ToggleButtonGroup>
            <TextField
              size="small"
              placeholder="Buscar origem, ação, usuário ou detalhe..."
              value={buscaLog}
              onChange={(e) => onChangeBuscaLog(e.target.value)}
              sx={{ minWidth: { xs: "100%", sm: 260 } }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
                endAdornment: buscaLog ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      onClick={() => onChangeBuscaLog("")}
                      aria-label="Limpar busca de logs"
                    >
                      <ClearIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              }}
            />
          </Stack>
        </Box>

        <Stack
          spacing={1.5}
          sx={{
            display: { xs: "flex", md: "none" },
            maxHeight: 420,
            overflowY: "auto",
            pr: 0.5,
          }}
        >
          {logsFiltrados.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 2.5, textAlign: "center" }}>
              <Typography variant="body2" color="text.secondary">
                Nenhum log encontrado.
              </Typography>
            </Paper>
          ) : (
            logsFiltrados.map((log, idx) => {
              const nomeExibicao =
                log.NomeUsuario ||
                (log.UsuarioId ? `Usuário #${log.UsuarioId}` : "Sistema / Anônimo");
              return (
                <Paper key={log.Id ?? `${log.OcorridoEm}-${idx}`} variant="outlined" sx={{ p: 2, flexShrink: 0 }}>
                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 1,
                    }}
                  >
                    <Box>
                      <Typography variant="subtitle2" fontWeight={700}>
                        {log.Acao}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block">
                        {formatarDataHoraBrasilia(log.OcorridoEm || log.CriadoEm)} · {log.Origem || "-"}
                      </Typography>
                    </Box>
                    <Chip
                      label={log.Status || "info"}
                      color={corStatusLog(log.Status)}
                      size="small"
                    />
                  </Box>
                  <Typography variant="body2" sx={{ mt: 1 }}>
                    <strong>Usuário:</strong> {nomeExibicao}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    component="div"
                    sx={{ mt: 0.5, wordBreak: "break-word", fontFamily: "monospace" }}
                  >
                    {formatarDetalhesLog(log.Detalhes)}
                  </Typography>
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
                <TableCell><strong>Data/Hora</strong></TableCell>
                <TableCell><strong>Usuário</strong></TableCell>
                <TableCell><strong>Origem</strong></TableCell>
                <TableCell><strong>Ação</strong></TableCell>
                <TableCell><strong>Status</strong></TableCell>
                <TableCell><strong>Detalhes</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {logsFiltrados.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 3 }}>
                    Nenhum log encontrado.
                  </TableCell>
                </TableRow>
              ) : (
                logsFiltrados.map((log, idx) => {
                  const nomeExibicao =
                    log.NomeUsuario ||
                    (log.UsuarioId ? `Usuário #${log.UsuarioId}` : "Sistema / Anônimo");
                  return (
                    <TableRow key={log.Id ?? `${log.OcorridoEm}-${idx}`}>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>
                        {formatarDataHoraBrasilia(log.OcorridoEm || log.CriadoEm)}
                      </TableCell>
                      <TableCell>{nomeExibicao}</TableCell>
                      <TableCell>{log.Origem || "-"}</TableCell>
                      <TableCell>{log.Acao}</TableCell>
                      <TableCell>
                        <Chip
                          label={log.Status || "info"}
                          color={corStatusLog(log.Status)}
                          size="small"
                        />
                      </TableCell>
                      <TableCell
                        sx={{
                          maxWidth: 380,
                          wordBreak: "break-word",
                          fontFamily: "monospace",
                          fontSize: "0.75rem",
                        }}
                      >
                        {formatarDetalhesLog(log.Detalhes)}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
    </>
  );
}

export default AuditoriaLogsSection;