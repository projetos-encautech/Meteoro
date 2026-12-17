import React, { useMemo } from "react";
import Paper from "@mui/material/Paper";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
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
import InputAdornment from "@mui/material/InputAdornment";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import SearchIcon from "@mui/icons-material/Search";
import ClearIcon from "@mui/icons-material/Clear";
import { DEPARTAMENTO_PADRAO, obterDepartamentoUsuario } from "../../utils/adminHelpers";

function UsuariosSection({
  formUsuarioRef,
  editandoUsuarioId,
  nomeUsuarioForm,
  emailUsuarioForm,
  cargoUsuarioForm,
  departamentoUsuarioForm,
  senhaUsuarioForm,
  isAdminForm,
  primeiroLoginForm,
  salvandoUsuario,
  excluindoUsuarioId,
  zerandoHoras,
  buscaUsuario,
  usuariosLista,
  usuariosFiltrados,
  cargosLista = [],
  editandoCargoId = null,
  nomeCargoForm = "",
  salvandoCargo = false,
  excluindoCargoId = null,
  departamentosLista = [],
  editandoDepartamentoId = null,
  nomeDepartamentoForm = "",
  salvandoDepartamento = false,
  excluindoDepartamentoId = null,
  onChangeBuscaUsuario,
  onChangeNomeUsuario,
  onChangeEmailUsuario,
  onChangeCargoUsuario,
  onChangeDepartamentoUsuario,
  onChangeSenhaUsuario,
  onChangeIsAdmin,
  onChangePrimeiroLogin,
  onLimparFormularioUsuario,
  onSalvarUsuario,
  onIniciarEdicaoUsuario,
  onExcluirUsuario,
  onChangeNomeCargo,
  onIniciarEdicaoCargo,
  onCancelarEdicaoCargo,
  onSalvarCargo,
  onExcluirCargo,
  onChangeNomeDepartamento,
  onIniciarEdicaoDepartamento,
  onCancelarEdicaoDepartamento,
  onSalvarDepartamento,
  onExcluirDepartamento,
}) {
  const opcoesCargo = useMemo(() => {
    const nomes = (Array.isArray(cargosLista) ? cargosLista : [])
      .map((c) => String(c?.Nome || "").trim())
      .filter(Boolean);
    const cargoAtual = String(cargoUsuarioForm || "").trim();
    if (cargoAtual && !nomes.some((n) => n.toLowerCase() === cargoAtual.toLowerCase())) {
      nomes.unshift(cargoAtual);
    }
    return Array.from(new Set(nomes));
  }, [cargosLista, cargoUsuarioForm]);

  const opcoesDepartamento = useMemo(() => {
    const nomes = (Array.isArray(departamentosLista) ? departamentosLista : [])
      .map((d) => String(d?.Nome || "").trim())
      .filter(Boolean);
    if (!nomes.some((n) => n.toLowerCase() === DEPARTAMENTO_PADRAO.toLowerCase())) {
      nomes.unshift(DEPARTAMENTO_PADRAO);
    }
    const deptoAtual = String(departamentoUsuarioForm || "").trim();
    if (deptoAtual && !nomes.some((n) => n.toLowerCase() === deptoAtual.toLowerCase())) {
      nomes.unshift(deptoAtual);
    }
    return Array.from(new Set(nomes));
  }, [departamentosLista, departamentoUsuarioForm]);

  return (
    <>
      <Paper ref={formUsuarioRef} elevation={2} sx={{ p: { xs: 2, md: 3 }, mb: 3 }}>
        <Typography variant="h6" fontWeight={600} sx={{ mb: 1 }}>
          {editandoUsuarioId ? `Editar Usuário (ID #${editandoUsuarioId})` : "Adicionar Novo Usuário"}
        </Typography>
        <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 2 }}>
          {editandoUsuarioId
            ? "Deixe a senha em branco para manter a senha atual do membro. Escolha um cargo e um departamento cadastrados."
            : "Selecione um cargo e um departamento cadastrados. Se não preencher a senha inicial, será definida como 123456 e exigirá troca no primeiro acesso."}
        </Typography>
        <Divider sx={{ mb: 2 }} />

        <Box component="form" onSubmit={onSalvarUsuario}>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} sm={6} md={4}>
              <TextField
                fullWidth
                size="small"
                label="Nome Completo"
                value={nomeUsuarioForm}
                disabled={salvandoUsuario || zerandoHoras}
                onChange={(e) => onChangeNomeUsuario(e.target.value)}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={4}>
              <TextField
                fullWidth
                size="small"
                type="email"
                label="E-mail"
                value={emailUsuarioForm}
                disabled={salvandoUsuario || zerandoHoras}
                onChange={(e) => onChangeEmailUsuario(e.target.value)}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={4}>
              <TextField
                select
                fullWidth
                size="small"
                label="Cargo"
                value={cargoUsuarioForm ?? ""}
                disabled={salvandoUsuario || zerandoHoras || opcoesCargo.length === 0}
                helperText={
                  opcoesCargo.length === 0
                    ? "Cadastre um cargo na lista abaixo primeiro"
                    : "Opções cadastradas"
                }
                onChange={(e) => onChangeCargoUsuario(e.target.value)}
              >
                {opcoesCargo.map((nomeCargo) => (
                  <MenuItem key={nomeCargo} value={nomeCargo}>
                    {nomeCargo}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6} md={6}>
              <TextField
                select
                fullWidth
                size="small"
                label="Departamento"
                value={departamentoUsuarioForm || DEPARTAMENTO_PADRAO}
                disabled={salvandoUsuario || zerandoHoras}
                helperText="Opções cadastradas (padrão: Geral)"
                onChange={(e) => onChangeDepartamentoUsuario(e.target.value)}
              >
                {opcoesDepartamento.map((nomeDepto) => (
                  <MenuItem key={nomeDepto} value={nomeDepto}>
                    {nomeDepto}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6} md={6}>
              <TextField
                fullWidth
                size="small"
                type="password"
                label={editandoUsuarioId ? "Nova Senha (opcional)" : "Senha Inicial (opcional)"}
                placeholder="Mínimo 6 caracteres"
                helperText="Vazio na criação = 123456"
                value={senhaUsuarioForm}
                disabled={salvandoUsuario || zerandoHoras}
                onChange={(e) => onChangeSenhaUsuario(e.target.value)}
              />
            </Grid>

            <Grid item xs={12} sm={6} md={3}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={isAdminForm}
                    disabled={salvandoUsuario || zerandoHoras}
                    onChange={(e) => onChangeIsAdmin(e.target.checked)}
                  />
                }
                label="Administrador (isAdmin)"
              />
            </Grid>
            <Grid item xs={12} sm={6} md={4}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={primeiroLoginForm}
                    disabled={salvandoUsuario || zerandoHoras}
                    onChange={(e) => onChangePrimeiroLogin(e.target.checked)}
                  />
                }
                label="Exigir troca de senha no 1º acesso"
              />
            </Grid>
            <Grid item xs={12} md={5}>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={1}
                justifyContent={{ xs: "stretch", md: "flex-end" }}
              >
                {editandoUsuarioId && (
                  <Button
                    type="button"
                    variant="outlined"
                    color="inherit"
                    disabled={salvandoUsuario || zerandoHoras}
                    onClick={onLimparFormularioUsuario}
                    fullWidth
                  >
                    Cancelar Edição
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="contained"
                  color="primary"
                  disabled={salvandoUsuario || zerandoHoras}
                  fullWidth
                >
                  {salvandoUsuario
                    ? "Salvando..."
                    : editandoUsuarioId
                      ? "Salvar Alterações"
                      : "Adicionar Usuário"}
                </Button>
              </Stack>
            </Grid>
          </Grid>
        </Box>

        <Divider sx={{ my: 3 }} />

        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            justifyContent: "space-between",
            alignItems: { xs: "stretch", sm: "center" },
            gap: 1.5,
            mb: 2,
          }}
        >
          <Typography variant="subtitle1" fontWeight={600}>
            Usuários do Sistema ({usuariosFiltrados.length}/{usuariosLista.length})
          </Typography>
          <TextField
            size="small"
            placeholder="Buscar nome, e-mail, cargo ou depto..."
            value={buscaUsuario}
            onChange={(e) => onChangeBuscaUsuario(e.target.value)}
            sx={{ minWidth: { xs: "100%", sm: 280 } }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
              endAdornment: buscaUsuario ? (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => onChangeBuscaUsuario("")} aria-label="Limpar busca">
                    <ClearIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : null,
            }}
          />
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
          {usuariosFiltrados.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 2.5, textAlign: "center" }}>
              <Typography variant="body2" color="text.secondary">
                Nenhum usuário encontrado.
              </Typography>
            </Paper>
          ) : (
            usuariosFiltrados.map((usr) => {
              const ehAdmin = Number(usr.isAdmin) === 1;
              const departamento = obterDepartamentoUsuario(usr);
              return (
                <Paper key={usr.Id} variant="outlined" sx={{ p: 2, flexShrink: 0 }}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1 }}>
                    <Box>
                      <Typography variant="subtitle2" fontWeight={700}>
                        #{usr.Id} · {usr.Nome}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ wordBreak: "break-word" }}>
                        {usr.Email}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block">
                        {usr.Cargo} · Depto: <strong>{departamento}</strong> · Total: <strong>{usr.horas || "00:00:00"}</strong>
                      </Typography>
                    </Box>
                    <Chip
                      label={ehAdmin ? "Admin" : "Membro"}
                      color={ehAdmin ? "secondary" : "default"}
                      size="small"
                    />
                  </Box>
                  <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                    <Button
                      size="small"
                      variant="outlined"
                      color="primary"
                      startIcon={<EditOutlinedIcon fontSize="small" />}
                      disabled={salvandoUsuario || excluindoUsuarioId === usr.Id || zerandoHoras}
                      onClick={() => onIniciarEdicaoUsuario(usr)}
                      fullWidth
                    >
                      Editar
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      startIcon={<DeleteOutlineIcon fontSize="small" />}
                      disabled={salvandoUsuario || excluindoUsuarioId === usr.Id || zerandoHoras}
                      onClick={() => onExcluirUsuario(usr)}
                      fullWidth
                    >
                      Excluir
                    </Button>
                  </Stack>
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
                <TableCell><strong>ID</strong></TableCell>
                <TableCell><strong>Nome</strong></TableCell>
                <TableCell><strong>E-mail</strong></TableCell>
                <TableCell><strong>Cargo</strong></TableCell>
                <TableCell><strong>Departamento</strong></TableCell>
                <TableCell><strong>Horas</strong></TableCell>
                <TableCell><strong>Perfil</strong></TableCell>
                <TableCell align="right"><strong>Ações</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {usuariosFiltrados.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} align="center" sx={{ py: 3 }}>
                    Nenhum usuário encontrado.
                  </TableCell>
                </TableRow>
              ) : (
                usuariosFiltrados.map((usr) => {
                  const ehAdmin = Number(usr.isAdmin) === 1;
                  const departamento = obterDepartamentoUsuario(usr);
                  return (
                    <TableRow key={usr.Id}>
                      <TableCell>{usr.Id}</TableCell>
                      <TableCell>{usr.Nome}</TableCell>
                      <TableCell>{usr.Email}</TableCell>
                      <TableCell>{usr.Cargo}</TableCell>
                      <TableCell>{departamento}</TableCell>
                      <TableCell>{usr.horas || "00:00:00"}</TableCell>
                      <TableCell>
                        <Chip
                          label={ehAdmin ? "Admin" : "Membro"}
                          color={ehAdmin ? "secondary" : "default"}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="right">
                        <IconButton
                          size="small"
                          color="primary"
                          disabled={salvandoUsuario || excluindoUsuarioId === usr.Id || zerandoHoras}
                          onClick={() => onIniciarEdicaoUsuario(usr)}
                          title="Editar usuário"
                        >
                          <EditOutlinedIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                          size="small"
                          color="error"
                          disabled={salvandoUsuario || excluindoUsuarioId === usr.Id || zerandoHoras}
                          onClick={() => onExcluirUsuario(usr)}
                          title="Excluir usuário"
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={6}>
          <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, height: "100%" }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
              <Typography variant="h6" fontWeight={600}>
                Cargos ({cargosLista.length})
              </Typography>
              <Chip label="Lista de Cargos" color="primary" size="small" variant="outlined" />
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Cadastre, edite ou exclua cargos disponíveis na seleção de usuários.
            </Typography>
            <Divider sx={{ mb: 2 }} />

            <Box component="form" onSubmit={onSalvarCargo} sx={{ mb: 2 }}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <TextField
                  fullWidth
                  size="small"
                  label={editandoCargoId ? `Editar Cargo #${editandoCargoId}` : "Novo Cargo"}
                  placeholder="Ex.: Trainee, Diretor de Projetos..."
                  value={nomeCargoForm}
                  disabled={salvandoCargo || zerandoHoras}
                  onChange={(e) => onChangeNomeCargo && onChangeNomeCargo(e.target.value)}
                />
                {editandoCargoId && (
                  <Button
                    type="button"
                    variant="outlined"
                    color="inherit"
                    disabled={salvandoCargo || zerandoHoras}
                    onClick={() => onCancelarEdicaoCargo && onCancelarEdicaoCargo()}
                  >
                    Cancelar
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="contained"
                  color="primary"
                  disabled={salvandoCargo || zerandoHoras}
                  sx={{ minWidth: 110 }}
                >
                  {salvandoCargo ? "Salvando..." : editandoCargoId ? "Salvar" : "Adicionar"}
                </Button>
              </Stack>
            </Box>

            <TableContainer sx={{ maxHeight: 260, overflowY: "auto", overflowX: "auto" }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell><strong>Cargo</strong></TableCell>
                    <TableCell align="right"><strong>Ações</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {cargosLista.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={2} align="center" sx={{ py: 2.5 }}>
                        Nenhum cargo cadastrado.
                      </TableCell>
                    </TableRow>
                  ) : (
                    cargosLista.map((cargo) => (
                      <TableRow key={cargo.Id}>
                        <TableCell>{cargo.Nome}</TableCell>
                        <TableCell align="right">
                          <IconButton
                            size="small"
                            color="primary"
                            disabled={salvandoCargo || excluindoCargoId === cargo.Id || zerandoHoras}
                            onClick={() => onIniciarEdicaoCargo && onIniciarEdicaoCargo(cargo)}
                            title="Editar cargo"
                          >
                            <EditOutlinedIcon fontSize="small" />
                          </IconButton>
                          <IconButton
                            size="small"
                            color="error"
                            disabled={salvandoCargo || excluindoCargoId === cargo.Id || zerandoHoras}
                            onClick={() => onExcluirCargo && onExcluirCargo(cargo)}
                            title="Excluir cargo"
                          >
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, height: "100%" }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
              <Typography variant="h6" fontWeight={600}>
                Departamentos ({departamentosLista.length})
              </Typography>
              <Chip label="Lista de Departamentos" color="secondary" size="small" variant="outlined" />
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Cadastre, edite ou exclua departamentos disponíveis na seleção de usuários.
            </Typography>
            <Divider sx={{ mb: 2 }} />

            <Box component="form" onSubmit={onSalvarDepartamento} sx={{ mb: 2 }}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <TextField
                  fullWidth
                  size="small"
                  label={
                    editandoDepartamentoId
                      ? `Editar Departamento #${editandoDepartamentoId}`
                      : "Novo Departamento"
                  }
                  placeholder="Ex.: Financeiro, Projetos, Comercial..."
                  value={nomeDepartamentoForm}
                  disabled={salvandoDepartamento || zerandoHoras}
                  onChange={(e) =>
                    onChangeNomeDepartamento && onChangeNomeDepartamento(e.target.value)
                  }
                />
                {editandoDepartamentoId && (
                  <Button
                    type="button"
                    variant="outlined"
                    color="inherit"
                    disabled={salvandoDepartamento || zerandoHoras}
                    onClick={() =>
                      onCancelarEdicaoDepartamento && onCancelarEdicaoDepartamento()
                    }
                  >
                    Cancelar
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="contained"
                  color="secondary"
                  disabled={salvandoDepartamento || zerandoHoras}
                  sx={{ minWidth: 110 }}
                >
                  {salvandoDepartamento
                    ? "Salvando..."
                    : editandoDepartamentoId
                      ? "Salvar"
                      : "Adicionar"}
                </Button>
              </Stack>
            </Box>

            <TableContainer sx={{ maxHeight: 260, overflowY: "auto", overflowX: "auto" }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell><strong>Departamento</strong></TableCell>
                    <TableCell align="right"><strong>Ações</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {departamentosLista.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={2} align="center" sx={{ py: 2.5 }}>
                        Nenhum departamento cadastrado.
                      </TableCell>
                    </TableRow>
                  ) : (
                    departamentosLista.map((depto) => (
                      <TableRow key={depto.Id}>
                        <TableCell>{depto.Nome}</TableCell>
                        <TableCell align="right">
                          <IconButton
                            size="small"
                            color="primary"
                            disabled={
                              salvandoDepartamento ||
                              excluindoDepartamentoId === depto.Id ||
                              zerandoHoras
                            }
                            onClick={() =>
                              onIniciarEdicaoDepartamento && onIniciarEdicaoDepartamento(depto)
                            }
                            title="Editar departamento"
                          >
                            <EditOutlinedIcon fontSize="small" />
                          </IconButton>
                          <IconButton
                            size="small"
                            color="error"
                            disabled={
                              salvandoDepartamento ||
                              excluindoDepartamentoId === depto.Id ||
                              zerandoHoras
                            }
                            onClick={() =>
                              onExcluirDepartamento && onExcluirDepartamento(depto)
                            }
                            title="Excluir departamento"
                          >
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </Grid>
      </Grid>
    </>
  );
}

export default UsuariosSection;