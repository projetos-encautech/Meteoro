import React, { useState, useEffect } from "react";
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
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 992 : true
  );

  useEffect(() => {
    const handleResize = () => setIsDesktop(window.innerWidth >= 992);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const notificarAtualizacao = () => {
    setAtualizacaoKey((prev) => prev + 1);
  };

  const alturaCardLista = isDesktop ? "86vh" : "auto";
  const maxAlturaCardLista = isDesktop ? undefined : "420px";

  return (
    <Container fluid className="mx-0 px-0">
      <Row className="mx-0 px-0 flex-column flex-md-row">
        <Col className="mx-0 px-0" xs={12} md="auto">
          <Sidebar />
        </Col>

        <Col className="mx-0 px-0" style={{ minWidth: 0 }}>
          <HeaderEncautech />

          <Row className="mx-0 px-2 px-md-3 g-3 my-1">
            <Col xs={12} lg={4} className="d-flex justify-content-center align-items-start">
              <div className="card-bg rounded-3 w-100 border d-flex flex-column">
                <div className="p-3 p-md-4 d-flex flex-column h-100">
                  <div className="d-flex align-items-center justify-content-between">
                    <h4 className="m-0 h5 font-weight-bold text-dark">
                      Abra seu ponto
                    </h4>
                    <div className="py-1 px-2 bg-grey rounded-circle">
                      <i className="fas fa-suitcase"></i>
                    </div>
                  </div>
                  <FormLogin onPresencaRegistrada={notificarAtualizacao} />
                </div>
              </div>
            </Col>

            <Col xs={12} lg={4} className="d-flex justify-content-center align-items-start">
              <div
                className="overflow-auto card-bg rounded-3 w-100 border d-flex flex-column"
                style={{ height: alturaCardLista, maxHeight: maxAlturaCardLista }}
              >
                <div className="p-3 p-md-4 d-flex flex-column h-100">
                  <div className="d-flex align-items-center justify-content-between">
                    <h4 className="m-0 h5 font-weight-bold text-dark">
                      Pontos abertos
                    </h4>
                    <button
                      type="button"
                      onClick={notificarAtualizacao}
                      title="Atualizar pontos abertos"
                      className="btn btn-sm btn-outline-secondary rounded-circle py-1 px-2"
                    >
                      <i className="fas fa-sync-alt"></i>
                    </button>
                  </div>
                  <CardPresenca
                    atualizacaoKey={atualizacaoKey}
                    onSaidaRegistrada={notificarAtualizacao}
                  />
                </div>
              </div>
            </Col>

            <Col xs={12} lg={4} className="d-flex justify-content-center align-items-start">
              <div
                className="overflow-auto card-bg rounded-3 w-100 border d-flex flex-column"
                style={{ height: alturaCardLista, maxHeight: maxAlturaCardLista }}
              >
                <div className="p-3 p-md-4 d-flex flex-column h-100">
                  <div className="d-flex align-items-center justify-content-between">
                    <h6 className="m-0 h5 font-weight-bold text-dark">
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