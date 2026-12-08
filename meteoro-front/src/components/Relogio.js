import React, { useState, useEffect, useMemo } from "react";

function parseHorasParaMs(horas) {
  if (!horas || typeof horas !== "string") return 0;

  const partes = horas
    .trim()
    .split(":")
    .map((parte) => Number.parseInt(parte, 10));
  const h = Number.isFinite(partes[0]) && partes[0] >= 0 ? partes[0] : 0;
  const m = Number.isFinite(partes[1]) && partes[1] >= 0 ? partes[1] : 0;
  const s = Number.isFinite(partes[2]) && partes[2] >= 0 ? partes[2] : 0;

  return ((h * 60 + m) * 60 + s) * 1000;
}

function parseEntradaParaMs(entrada) {
  if (!entrada) return Date.now();

  if (entrada instanceof Date) {
    const ms = entrada.getTime();
    return Number.isNaN(ms) ? Date.now() : ms;
  }

  const texto = String(entrada).trim();
  const comT = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}/.test(texto)
    ? texto.replace(/\s+/, "T")
    : texto;

  const temTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(comT);
  const normalizado =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(comT) && !temTimezone
      ? `${comT}Z`
      : comT;

  const parsed = new Date(normalizado).getTime();
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

function calcularTempoExibidoMs(entradaMs, milisTotais) {
  const decorridoSessao = Math.max(0, Date.now() - entradaMs);
  return decorridoSessao + milisTotais;
}

function formatarDuracao(ms) {
  const tempoValido = Math.max(0, ms);
  const totalSegundos = Math.floor(tempoValido / 1000);

  const horasf = Math.floor(totalSegundos / 3600);
  const minutos = Math.floor((totalSegundos % 3600) / 60);
  const segundos = totalSegundos % 60;

  return [horasf, minutos, segundos]
    .map((valor) => String(valor).padStart(2, "0"))
    .join(":");
}

function Relogio({ horas, Entrada }) {
  const milisTotais = useMemo(() => parseHorasParaMs(horas), [horas]);
  const entradaMs = useMemo(() => parseEntradaParaMs(Entrada), [Entrada]);

  const [diff, setDiff] = useState(() =>
    calcularTempoExibidoMs(entradaMs, milisTotais)
  );

  useEffect(() => {
    const atualizarTempo = () => {
      setDiff(calcularTempoExibidoMs(entradaMs, milisTotais));
    };

    atualizarTempo();
    const timerID = setInterval(atualizarTempo, 1000);

    return () => clearInterval(timerID);
  }, [entradaMs, milisTotais]);

  return (
    <div>
      <h2>{formatarDuracao(diff)}</h2>
    </div>
  );
}

export default Relogio;