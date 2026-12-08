import React, { useState, useEffect, useCallback } from "react";
import "bootstrap/dist/css/bootstrap.min.css";
import Container from "react-bootstrap/Container";
import Row from "react-bootstrap/Row";
import Col from "react-bootstrap/Col";
import Sidebar from "../Sidebar";
import FormLogin from "../FormLogin";
import CardPresenca from "../CardPresenca";
import CardHorasFeitas from "../CardHorasFeita";
import HeaderEncautech from "../HeaderEncautech";
import FooterEncautech from "../FooterEncautech";

function Presenca() {
  const [atualizacaoKey, setAtualizacaoKey] = useState(0);
  const [atualizando, setAtualizando] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 992 : true
  );

  useEffect(() => {
    const handleResize = () => setIsDesktop(window.innerWidth >= 992);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const notificarAtualizacao = useCallback(() => {
    setAtualizando(true);
    setAtualizacaoKey((prev) => prev + 1);
    window.setTimeout(() => {
      setAtualizando(false);
    }, 600);
  }, []);

  const rolarParaSecao = (id) => {
    const elemento = document.getElementById(id);
    if (elemento) {
      elemento.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const alturaCardLista = isDesktop ? "86vh" : "auto";
  const maxAlturaCardLista = isDesktop ? undefined : "none";

  return (
    <Container fluid className="mx-0 px-0 overflow-x-hidden">
      <Row className="mx-0 px-0 flex-column flex-md-row">
        <Col className="mx-0 px-0" xs={12} md="auto">
          <Sidebar />
        </Col>

        <Col className="mx-0 px-0" style={{ minWidth: 0 }}>
          <HeaderEncautech />

          {/* Atalhos rápidos apenas no mobile para navegar entre os blocos */}
          <div className="d-flex d-lg-none gap-2 px-2 pt-2 pb-1 flex-wrap">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary rounded-pill px-3"
              onClick={() => rolarParaSecao("secao-abrir-ponto")}
            >
              Login
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary rounded-pill px-3"
              onClick={() => rolarParaSecao("secao-pontos-abertos")}
            >
              Pontos abertos
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary rounded-pill px-3"
              onClick={() => rolarParaSecao("secao-ranking-horas")}
            >
              Ranking
            </button>
          </div>

          <Row className="mx-0 px-2 px-md-3 g-3 my-1">
            <Col
              id="secao-abrir-ponto"
              xs={12}
              lg={4}
              className="d-flex justify-content-center align-items-start"
              style={{ scrollMarginTop: "76px" }}
            >
              <div className="card-bg rounded-3 w-100 border d-flex flex-column shadow-sm">
                <div className="p-3 p-md-4 d-flex flex-column h-100">
                  <div className="d-flex align-items-center justify-content-between mb-2">
                    <h4 className="m-0 h5 fw-bold text-dark">
                      Acesso do membro
                    </h4>
                    <div className="py-1 px-2 bg-grey rounded-circle">
                      <i className="fas fa-user-check"></i>
                    </div>
                  </div>
                  <FormLogin
                    onAutenticado={notificarAtualizacao}
                    onPresencaRegistrada={notificarAtualizacao}
                  />
                </div>
              </div>
            </Col>

            <Col
              id="secao-pontos-abertos"
              xs={12}
              lg={4}
              className="d-flex justify-content-center align-items-start"
              style={{ scrollMarginTop: "76px" }}
            >
              <div
                className="overflow-auto card-bg rounded-3 w-100 border d-flex flex-column shadow-sm"
                style={{ height: alturaCardLista, maxHeight: maxAlturaCardLista }}
              >
                <div className="p-3 p-md-4 d-flex flex-column h-100">
                  <div className="d-flex align-items-center justify-content-between mb-2">
                    <h4 className="m-0 h5 fw-bold text-dark">
                      Pontos abertos
                    </h4>
                    <button
                      type="button"
                      onClick={notificarAtualizacao}
                      disabled={atualizando}
                      title="Atualizar pontos abertos"
                      aria-label="Atualizar pontos abertos"
                      className="btn btn-sm btn-outline-secondary rounded-circle py-1 px-2"
                    >
                      <i className={`fas fa-sync-alt ${atualizando ? "fa-spin" : ""}`}></i>
                    </button>
                  </div>
                  <CardPresenca
                    atualizacaoKey={atualizacaoKey}
                    onSaidaRegistrada={notificarAtualizacao}
                  />
                </div>
              </div>
            </Col>

            <Col
              id="secao-ranking-horas"
              xs={12}
              lg={4}
              className="d-flex justify-content-center align-items-start"
              style={{ scrollMarginTop: "76px" }}
            >
              <div
                className="overflow-auto card-bg rounded-3 w-100 border d-flex flex-column shadow-sm"
                style={{ height: alturaCardLista, maxHeight: maxAlturaCardLista }}
              >
                <div className="p-3 p-md-4 d-flex flex-column h-100">
                  <div className="d-flex align-items-center justify-content-between mb-2">
                    <h6 className="m-0 h5 fw-bold text-dark">
                      Ranking de horas
                    </h6>
                    <div className="rounded-circle bg-grey py-1 px-2">
                      <i className="fas fa-user"></i>
                    </div>
                  </div>
                  <CardHorasFeitas atualizacaoKey={atualizacaoKey} />
                </div>
              </div>
            </Col>
          </Row>

          <FooterEncautech />
        </Col>
      </Row>
    </Container>
  );
}

export default Presenca;