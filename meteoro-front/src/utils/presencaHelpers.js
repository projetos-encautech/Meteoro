import { createTheme } from "@mui/material/styles";

// Coordenadas da sede (CEFET-MG Leopoldina), raio permitido e fallback do tempo mínimo de ponto
export const SEDE_LAT = -21.533;
export const SEDE_LNG = -42.635;
export const RAIO_PERMITIDO_METROS = 150;
export const ALERTA_PRECISAO_METROS = 80;
export const TEMPO_MINIMO_PONTO_MINUTOS_PADRAO = 30;

export const SEDE_PADRAO = {
  Id: 0,
  Nome: "Sede Principal (CEFET-MG Leopoldina)",
  Latitude: SEDE_LAT,
  Longitude: SEDE_LNG,
  RaioMetros: RAIO_PERMITIDO_METROS,
  Ativo: 1,
};

export const DIALOGO_MINIMO_PRESENCA_INICIAL = {
  open: false,
  idAlvo: null,
  emailAlvo: "",
  accuracy: null,
  coords: null,
  segundosDecorridos: 0,
  minimoMinutos: TEMPO_MINIMO_PONTO_MINUTOS_PADRAO,
};

export const presencaTheme = createTheme({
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

export function normalizarMinutosMinimo(valor, fallback = TEMPO_MINIMO_PONTO_MINUTOS_PADRAO) {
  const num = Number(valor);
  if (!Number.isInteger(num) || num < 0 || num > 240) {
    return fallback;
  }
  return num;
}

export function normalizarLocais(lista) {
  if (!Array.isArray(lista)) return [SEDE_PADRAO];
  const validos = lista
    .filter((item) => item && (item.Ativo === undefined || Number(item.Ativo) === 1))
    .map((item, idx) => {
      const lat = Number(item.Latitude ?? item.latitude);
      const lng = Number(item.Longitude ?? item.longitude);
      const raio = Number(item.RaioMetros ?? item.raioMetros ?? RAIO_PERMITIDO_METROS);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      return {
        Id: item.Id ?? item.id ?? idx + 1,
        Nome: String(item.Nome ?? item.nome ?? `Local ${idx + 1}`),
        Latitude: lat,
        Longitude: lng,
        RaioMetros: Number.isFinite(raio) && raio > 0 ? raio : RAIO_PERMITIDO_METROS,
      };
    })
    .filter(Boolean);

  return validos.length > 0 ? validos : [SEDE_PADRAO];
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

export function avaliarLocalizacaoPermitida(latitude, longitude, locais) {
  const lista = normalizarLocais(locais);
  let melhorLocal = null;
  let menorDistancia = Infinity;

  for (const local of lista) {
    const distancia = calcularDistanciaMetros(
      latitude,
      longitude,
      local.Latitude,
      local.Longitude
    );
    if (distancia <= local.RaioMetros) {
      return {
        permitido: true,
        local,
        distancia,
      };
    }
    if (distancia < menorDistancia) {
      menorDistancia = distancia;
      melhorLocal = local;
    }
  }

  return {
    permitido: false,
    local: melhorLocal,
    distancia: Number.isFinite(menorDistancia) ? menorDistancia : null,
  };
}

export function obterMensagemErroGeolocalizacao(error) {
  if (!error) {
    return "Não foi possível obter sua localização. Ative o GPS e tente novamente.";
  }
  switch (error.code) {
    case 1:
      return "Permissão de localização negada. Ative o acesso à localização nas configurações do navegador/aparelho para fechar o ponto.";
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

export function obterHorasAcumuladasMembro(user) {
  const bruto =
    user?.horas ??
    user?.Horas ??
    user?.totalHoras ??
    user?.horas_totais ??
    "00:00:00";
  const texto = String(bruto ?? "").trim();
  return texto || "00:00:00";
}

export function obterIniciais(nome) {
  if (!nome || typeof nome !== "string") return "E";
  const partes = nome.trim().split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0] || ""}${partes[partes.length - 1][0] || ""}`.toUpperCase();
}

export function formatarCargoDiretoria(user) {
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