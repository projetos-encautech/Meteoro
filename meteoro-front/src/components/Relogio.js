import React, { useState, useEffect, useMemo, useCallback } from 'react';

function parseHorasParaMs(horas) {
  if (!horas || typeof horas !== 'string') return 0;

  const partes = horas.trim().split(':').map((parte) => Number.parseInt(parte, 10));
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
  const normalizado = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}/.test(texto)
    ? texto.replace(/\s+/, 'T')
    : texto;

  const parsed = new Date(normalizado).getTime();
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

function formatarDuracao(ms) {
  const tempoValido = Math.max(0, ms);
  const totalSegundos = Math.floor(tempoValido / 1000);

  const horasf = Math.floor(totalSegundos / 3600);
  const minutos = Math.floor((totalSegundos % 3600) / 60);
  const segundos = totalSegundos % 60;

  return [horasf, minutos, segundos]
    .map((valor) => String(valor).padStart(2, '0'))
    .join(':');
}

function Relogio({ horas, Entrada }) {
  const milisTotais = useMemo(() => parseHorasParaMs(horas), [horas]);
  const entradaMs = useMemo(() => parseEntradaParaMs(Entrada), [Entrada]);

  const calcularDiff = useCallback(() => {
    const decorridoSessao = Math.max(0, Date.now() - entradaMs);
    return decorridoSessao + milisTotais;
  }, [entradaMs, milisTotais]);

  const [diff, setDiff] = useState(calcularDiff);

  useEffect(() => {
    setDiff(calcularDiff());
    const timerID = setInterval(() => {
      setDiff(calcularDiff());
    }, 1000);

    return () => clearInterval(timerID);
  }, [calcularDiff]);

  const horaFormatada = formatarDuracao(diff);

  return (
    <div>
      <h2>{horaFormatada}</h2>
    </div>
  );
}

export default Relogio;