import React, { useState, useEffect, useCallback, useRef } from "react";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Alert from "@mui/material/Alert";
import Collapse from "@mui/material/Collapse";
import CircularProgress from "@mui/material/CircularProgress";
import LinearProgress from "@mui/material/LinearProgress";
import { Typography } from "@mui/material";
import axios from "axios";

const API_URL = "https://meteoro-mxev.onrender.com";
const COLD_START_DELAY_MS = 3500;

function obterIniciais(nome) {
  if (!nome || typeof nome !== "string") return "E";
  const partes = nome.trim().split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0] || ""}${partes[partes.length - 1][0] || ""}`.toUpperCase();
}

function formatarCargoDiretoria(user) {
  if (!user || typeof user !== "object") return "";
  const cargo = String(user.Cargo ?? user.cargo ?? "").trim();
  const diretoria = String(
    user.Departamento ??
      user.departamento ??
      user.Diretoria ??
      user.diretoria ??
      user.Setor ??
      user.setor ??
      ""
  ).trim();
  if (cargo && diretoria) return `${cargo} - ${diretoria}`;
  return cargo || diretoria;
}

function normalizarMetaHoras(valor) {
  const num = Number(valor ?? 4);
  return Number.isFinite(num) && num >= 0 ? num : 4;
}

function calcularProgressoMeta(user, metaHoras) {
  if (!metaHoras || metaHoras <= 0) return 100;
  if (typeof user?.segundos_semana === "number") {
    const pct = (user.segundos_semana / (metaHoras * 3600)) * 100;
    return Math.max(0, Math.min(100, pct));
  }
  const partes = String(user?.horas_semana || "00:00:00").split(":").map(Number);
  if (partes.length === 3 && partes.every((n) => !Number.isNaN(n))) {
    const totalHoras = partes[0] + partes[1] / 60 + partes[2] / 3600;
    return Math.max(0, Math.min(100, (totalHoras / metaHoras) * 100));
  }
  return 0;
}

function CardHorasFeita({ atualizacaoKey = 0 }) {
  const [userData, setUserData] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [alerta, setAlerta] = useState({ open: false, severity: "error", message: "" });

  const coldStartTimerRef = useRef(null);
  const desmontadoRef = useRef(false);
  const requisicaoSeqRef = useRef(0);
  const temDadosRef = useRef(false);

  useEffect(() => {
    temDadosRef.current = userData.length > 0;
  }, [userData.length]);

  const limparColdStartTimer = useCallback(() => {
    if (coldStartTimerRef.current) {
      clearTimeout(coldStartTimerRef.current);
      coldStartTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    desmontadoRef.current = false;
    return () => {
      desmontadoRef.current = true;
      limparColdStartTimer();
    };
  }, [limparColdStartTimer]);

  const mostrarAlerta = useCallback((severity, message) => {
    if (desmontadoRef.current) return;
    setAlerta({ open: true, severity, message });
  }, []);

  const fecharAlerta = () => {
    setAlerta((prev) => ({ ...prev, open: false }));
  };

  const agendarAvisoColdStart = useCallback(() => {
    limparColdStartTimer();
    if (temDadosRef.current) return;
    coldStartTimerRef.current = setTimeout(() => {
      if (!desmontadoRef.current) {
        mostrarAlerta(
          "info",
          "O servidor do Meteoro está iniciando após um período de inatividade. Aguarde mais alguns segundos..."
        );
      }
    }, COLD_START_DELAY_MS);
  }, [limparColdStartTimer, mostrarAlerta]);

  const fetchData = useCallback(async () => {
    const seqAtual = ++requisicaoSeqRef.current;
    if (!desmontadoRef.current) {
      setCarregando(true);
    }
    agendarAvisoColdStart();
    try {
      const response = await axios.get(`${API_URL}/ranking-membros`, { timeout: 15000 });
      limparColdStartTimer();
      if (desmontadoRef.current || seqAtual !== requisicaoSeqRef.current) return;
      setUserData(Array.isArray(response.data) ? response.data : []);
      setAlerta((prev) => (prev.severity === "info" ? { ...prev, open: false } : prev));
    } catch (error) {
      limparColdStartTimer();
      if (desmontadoRef.current || seqAtual !== requisicaoSeqRef.current) return;
      console.error("Erro ao buscar dados da API:", error);
      const mensagem =
        error?.code === "ECONNABORTED"
          ? "O servidor demorou para responder ao carregar o ranking. Tente novamente."
          : "Não foi possível carregar o ranking de horas.";
      mostrarAlerta("error", mensagem);
    } finally {
      limparColdStartTimer();
      if (!desmontadoRef.current && seqAtual === requisicaoSeqRef.current) {
        setCarregando(false);
      }
    }
  }, [agendarAvisoColdStart, limparColdStartTimer, mostrarAlerta]);

  useEffect(() => {
    fetchData();
  }, [fetchData, atualizacaoKey]);

  return (
    <Box sx={{ mt: 1.5, width: "100%" }}>
      <Collapse in={alerta.open}>
        <Alert severity={alerta.severity} onClose={fecharAlerta} sx={{ mb: 1.5 }}>
          {alerta.message}
        </Alert>
      </Collapse>

      {carregando && userData.length === 0 ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
          <CircularProgress size={28} sx={{ color: "#ffa500" }} />
        </Box>
      ) : userData.length === 0 ? (
        <Box
          sx={{
            py: 3.5,
            px: 2,
            width: "100%",
            maxWidth: { xs: "100%", sm: 340 },
            mx: "auto",
            textAlign: "center",
            borderRadius: "12px",
            bgcolor: "#ffffff",
            boxShadow:
              "0 2px 4px -2px rgba(0,0,0,0.2), 0 4px 16px -2px rgba(0, 0, 0, 0.14)",
          }}
        >
          <Typography variant="body2" color="text.secondary">
            Nenhum membro registrado no ranking ainda.
          </Typography>
        </Box>
      ) : (
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 1.5,
            width: "100%",
            maxWidth: { xs: "100%", sm: 340 },
            mx: "auto",
            height: { xs: 420, md: "calc(100vh - 190px)" },
            maxHeight: { xs: 420, md: "calc(100vh - 190px)" },
            minHeight: 320,
            overflowY: "auto",
            px: 0.5,
            py: 0.5,
          }}
        >
          {userData.map((user, index) => {
            const meta = normalizarMetaHoras(user.meta_semanal_horas);
            const cumprida = Boolean(user.cumprida_semana);
            const emFerias = Boolean(user.em_ferias);
            const progresso = calcularProgressoMeta(user, meta);
            const cargoDiretoria = formatarCargoDiretoria(user);

            return (
              <Box
                key={`${user.Id ?? "membro"}-${index}`}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1.5,
                  p: 1.5,
                  width: "100%",
                  flexShrink: 0,
                  bgcolor: "#ffffff",
                  borderRadius: "12px",
                  overflow: "hidden",
                  boxShadow:
                    "0 2px 4px -2px rgba(0,0,0,0.2), 0 4px 16px -2px rgba(0, 0, 0, 0.14)",
                }}
              >
                <Avatar
                  src=""
                  alt={user.Nome || "Membro"}
                  sx={{
                    borderRadius: 2.5,
                    width: 44,
                    height: 44,
                    bgcolor: index === 0 ? "#ffa500" : "#4d4b5f",
                    color: "#fff",
                    fontWeight: 700,
                    fontSize: "0.95rem",
                    flexShrink: 0,
                  }}
                >
                  {obterIniciais(user.Nome)}
                </Avatar>

                <Box sx={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, minWidth: 0 }}>
                    <Typography
                      variant="caption"
                      sx={{
                        fontWeight: 700,
                        color: "#db562b",
                        flexShrink: 0,
                      }}
                    >
                      #{index + 1}
                    </Typography>
                    <Typography
                      variant="subtitle2"
                      fontWeight={700}
                      color="#4d4b5f"
                      noWrap
                      title={user.Nome}
                    >
                      {user.Nome}
                    </Typography>
                  </Box>

                  <Typography
                    variant="caption"
                    color="#696c6f"
                    display="block"
                    noWrap
                    title={cargoDiretoria}
                  >
                    {cargoDiretoria}
                  </Typography>

                  <Typography
                    variant="caption"
                    component="div"
                    sx={{ fontWeight: 700, mt: 0.5, color: "#222" }}
                  >
                    Horas Cumpridas: {user.horas || "00:00:00"}
                  </Typography>

                  <Box
                    sx={{
                      mt: 0.5,
                      display: "flex",
                      alignItems: "center",
                      gap: 0.75,
                      flexWrap: "wrap",
                    }}
                  >
                    <Chip
                      size="small"
                      color={emFerias ? "info" : cumprida ? "success" : "warning"}
                      label={
                        emFerias
                          ? "Férias (Meta 0h)"
                          : `Semana: ${user.horas_semana || "00:00:00"} / ${meta}h`
                      }
                    />
                    {user.motivo_semana && !emFerias && (
                      <Typography variant="caption" color="text.secondary" noWrap>
                        ({user.motivo_semana})
                      </Typography>
                    )}
                  </Box>

                  {!emFerias && meta > 0 && (
                    <Box sx={{ width: "100%", mt: 0.75, pr: 0.25 }}>
                      <LinearProgress
                        variant="determinate"
                        value={progresso}
                        color={cumprida ? "success" : "primary"}
                        sx={{
                          width: "100%",
                          height: 6,
                          borderRadius: 99,
                          bgcolor: "rgba(0, 0, 0, 0.08)",
                        }}
                      />
                    </Box>
                  )}
                </Box>
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );
}

export default CardHorasFeita;