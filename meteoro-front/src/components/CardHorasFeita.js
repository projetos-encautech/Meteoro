import React, { useState, useEffect, useCallback } from "react";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import { styled } from "@mui/material/styles";
import { Typography } from "@mui/material";
import axios from "axios";

const API_URL = "https://meteoro-mxev.onrender.com";

const titleFontSize = "1rem";
const subtitleFontSize = "0.75rem";
const family = "'Open Sans', sans-serif";

const tutorInfoStyles = () => ({
  title: {
    fontFamily: family,
    color: "#4d4b5f",
    fontSize: titleFontSize,
    lineHeight: 1.2,
    fontWeight: 700,
    marginBottom: "0.125rem",
  },
  subtitle: {
    fontFamily: family,
    color: "#696c6f",
    fontWeight: 500,
    fontSize: subtitleFontSize,
    lineHeight: 1.4,
  },
});

const StyledIconButton = styled(IconButton)(() => ({
  backgroundColor: "#fff",
  boxShadow: "0 1px 4px 0 rgba(0,0,0,0.12)",
  color: "rgba(0, 0, 0, 0.54)",
  "&:hover": {
    backgroundColor: "#fff",
    color: "#000",
  },
}));

function CardHorasFeita({ atualizacaoKey = 0 }) {
  const [userData, setUserData] = useState([]);

  const fetchData = useCallback(async () => {
    try {
      const response = await axios.get(`${API_URL}/ranking-membros`, { timeout: 15000 });
      setUserData(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      console.error("Erro ao buscar dados da API:", error);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData, atualizacaoKey]);

  return (
    <>
      {userData.map((user) => {
        const meta = Number(user.meta_semanal_horas ?? 4);
        const cumprida = Boolean(user.cumprida_semana);
        const emFerias = Boolean(user.em_ferias);

        return (
          <Box
            display="flex"
            p={1.5}
            maxWidth={350}
            gap={2}
            bgcolor={"#f5f5f5"}
            borderRadius={4}
            sx={{
              alignItems: "center",
              marginY: 1.0,
              marginX: 2.0,
              boxShadow:
                "0 2px 4px -2px rgba(0,0,0,0.24), 0 4px 24px -2px rgba(0, 0, 0, 0.2)",
            }}
            key={user.Id}
          >
            <Box>
              <Avatar
                src={""}
                sx={{ borderRadius: 3, width: 48, height: 48 }}
              >
                E
              </Avatar>
            </Box>
            <Box sx={{ flex: "auto" }} useStyles={tutorInfoStyles}>
              <Typography fontWeight={700}>{user.Nome}</Typography>
              <Typography variant="body2" color="text.secondary">{user.Cargo}</Typography>
              <Typography variant="caption" component="div" sx={{ fontWeight: 700, mt: 0.5 }}>
                Horas Cumpridas: {user.horas || "00:00:00"}
              </Typography>
              <Box sx={{ mt: 0.5, display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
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
                  <Typography variant="caption" color="text.secondary">
                    ({user.motivo_semana})
                  </Typography>
                )}
              </Box>
            </Box>
          </Box>
        );
      })}
    </>
  );
}

export default CardHorasFeita;