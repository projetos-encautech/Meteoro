import { createTheme } from "@mui/material/styles";

// Fallback da sede (CEFET-MG Leopoldina) caso a API de locais ainda não responda
export const LOCAIS_PADRAO = [
  {
    Id: 0,
    Nome: "Sede Principal",
    Latitude: -21.533,
    Longitude: -42.635,
    RaioMetros: 150,
    Ativo: 1,
  },
];

export const ALERTA_PRECISAO_METROS = 80;
export const TEMPO_MINIMO_PONTO_MINUTOS_PADRAO = 30;

export const EXPEDIENTE_PADRAO = {
  diasSemana: [1, 2, 3, 4, 5],
  horaInicio: "07:00",
  horaFim: "19:00",
  resumo: "segunda a sexta, das 07:00 às 19:00",
};

export const DIALOGO_MINIMO_INICIAL = {
  open: false,
  accuracy: null,
  coords: null,
  segundosDecorridos: 0,
  minimoMinutos: TEMPO_MINIMO_PONTO_MINUTOS_PADRAO,
};

const MAPA_DIA_EN_NUM = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export const pontoUsuarioTheme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#ffa500",
    },
    secondary: {
      main: "#db562b",
    },
  },
  components: {
    MuiButton: { defaultProps: { size: "medium" } },
  },
  shape: {
    borderRadius: 16,
  },
});

export function horaHHMMParaMin(str) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(str || "").trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function verificarExpedienteAgora(expediente) {
  const dias =
    Array.isArray(expediente?.diasSemana) && expediente.diasSemana.length > 0
      ? expediente.diasSemana.map(Number)
      : EXPEDIENTE_PADRAO.diasSemana;
  const minInicio = horaHHMMParaMin(expediente?.horaInicio) ?? 7 * 60;
  const minFim = horaHHMMParaMin(expediente?.horaFim) ?? 19 * 60;

  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());

  const map = {};
  partes.forEach((p) => {
    map[p.type] = p.value;
  });

  const diaNum = MAPA_DIA_EN_NUM[map.weekday] ?? 0;
  if (!dias.includes(diaNum)) return false;

  const h = Number(map.hour === "24" ? 0 : map.hour);
  const m = Number(map.minute || 0);
  const minAtual = h * 60 + m;

  if (minFim === minInicio) return false;
  if (minFim > minInicio) {
    return minAtual >= minInicio && minAtual < minFim;
  }
  return minAtual >= minInicio || minAtual < minFim;
}

export function normalizarMinutosMinimo(valor, fallback = TEMPO_MINIMO_PONTO_MINUTOS_PADRAO) {
  const num = Number(valor);
  if (!Number.isInteger(num) || num < 0 || num > 240) {
    return fallback;
  }
  return num;
}

export function calcularDistanciaMetros(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

export function avaliarLocaisUsuario(latitude, longitude, locais = LOCAIS_PADRAO) {
  const lista = Array.isArray(locais) && locais.length > 0 ? locais : LOCAIS_PADRAO;
  let menorDistancia = Infinity;
  let localMaisProximo = lista[0];

  for (const local of lista) {
    const raio = Number(local.RaioMetros) > 0 ? Number(local.RaioMetros) : 150;
    const dist = calcularDistanciaMetros(
      latitude,
      longitude,
      Number(local.Latitude),
      Number(local.Longitude)
    );
    if (dist < menorDistancia) {
      menorDistancia = dist;
      localMaisProximo = local;
    }
    if (dist <= raio) {
      return {
        permitido: true,
        local,
        distancia: Math.round(dist),
      };
    }
  }

  return {
    permitido: false,
    localMaisProximo,
    distancia: Number.isFinite(menorDistancia) ? Math.round(menorDistancia) : null,
  };
}

export function obterMensagemErroGeolocalizacao(error, acao = "registrar o ponto") {
  if (!error) {
    return `Não foi possível obter sua localização. Ative o GPS e tente novamente para ${acao}.`;
  }
  switch (error.code) {
    case 1:
      return `Permissão de localização negada. Ative o acesso à localização nas configurações do navegador/aparelho para ${acao}.`;
    case 2:
      return "Sinal de localização indisponível no momento. Se estiver em área fechada, aproxime-se de janela/área aberta e tente novamente.";
    case 3:
      return "A leitura do GPS demorou mais que o esperado. Verifique se o GPS está ativo e tente novamente.";
    default:
      return `Não foi possível obter sua localização. Ative o GPS/permissão de localização e tente novamente. (${error.message || "erro desconhecido"})`;
  }
}

export function obterPosicaoComFallback() {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      resolve,
      (errAltaPrecisao) => {
        if (errAltaPrecisao?.code === 3 || errAltaPrecisao?.code === 2) {
          navigator.geolocation.getCurrentPosition(
            resolve,
            () => reject(errAltaPrecisao),
            {
              enableHighAccuracy: false,
              timeout: 8000,
              maximumAge: 15000,
            }
          );
        } else {
          reject(errAltaPrecisao);
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  });
}

export function calcularSegundosDesdeEntrada(entrada) {
  if (!entrada) return null;
  const tEntrada = new Date(entrada).getTime();
  if (Number.isNaN(tEntrada)) return null;
  return Math.max(0, Math.floor((Date.now() - tEntrada) / 1000));
}

export function formatarMinutosSegundos(totalSegundos) {
  const segs = Math.max(0, Math.floor(Number(totalSegundos) || 0));
  const minutos = Math.floor(segs / 60);
  const restoSegundos = segs % 60;
  return `${String(minutos).padStart(2, "0")}min ${String(restoSegundos).padStart(2, "0")}s`;
}

export function obterIniciais(nome) {
  if (!nome || typeof nome !== "string") return "E";
  const partes = nome.trim().split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0] || ""}${partes[partes.length - 1][0] || ""}`.toUpperCase();
}

export function formatarCargoDiretoria(membro, fallbackMembro = null) {
  const origem = membro || fallbackMembro || {};
  const cargo = String(
    membro?.Cargo ??
      membro?.cargo ??
      fallbackMembro?.Cargo ??
      fallbackMembro?.cargo ??
      ""
  ).trim();
  const diretoria = String(
    origem.Departamento ??
      origem.departamento ??
      origem.Diretoria ??
      origem.diretoria ??
      origem.Setor ??
      origem.setor ??
      fallbackMembro?.Departamento ??
      fallbackMembro?.departamento ??
      fallbackMembro?.Diretoria ??
      fallbackMembro?.diretoria ??
      fallbackMembro?.Setor ??
      fallbackMembro?.setor ??
      ""
  ).trim();

  if (cargo && diretoria) return `${cargo} - ${diretoria}`;
  return cargo || diretoria;
}