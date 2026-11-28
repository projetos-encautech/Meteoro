import React, { useState, useEffect, useMemo, useCallback } from 'react';

function parseHorasParaMs(horas) {
  if (!horas || typeof horas !== 'string') return 0;

  const partes = horas.split(':').map((parte) => parseInt(parte, 10) || 0);
  const h = partes[0] || 0;
  const m = partes[1] || 0;
  const s = partes[2] || 0;

  return ((h * 60 + m) * 60 + s) * 1000;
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
  const entradaMs = useMemo(() => {
    const parsed = Entrada ? new Date(Entrada).getTime() : Date.now();
    return Number.isNaN(parsed) ? Date.now() : parsed;
  }, [Entrada]);

  const calcularDiff = useCallback(
    () => Date.now() - entradaMs + milisTotais,
    [entradaMs, milisTotais]
  );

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