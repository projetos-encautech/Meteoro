import React, { useState, useEffect, useCallback } from 'react';
import {
  CDBSidebar,
  CDBSidebarHeader,
  CDBSidebarMenuItem,
  CDBSidebarContent,
  CDBSidebarMenu,
  CDBSidebarFooter,
} from 'cdbreact';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  obterUsuarioAtivoSessao,
  obterAdminSessao,
  salvarUsuarioAtivoSessao,
  EVENTO_SESSAO_ATUALIZADA,
} from './FormLogin';
import './Sidebar.css';

const Sidebar = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [usuarioId, setUsuarioId] = useState(() => obterUsuarioAtivoSessao());
  const [isAdmin, setIsAdmin] = useState(() => Boolean(obterAdminSessao()));

  const atualizarSessao = useCallback(() => {
    setUsuarioId(obterUsuarioAtivoSessao());
    setIsAdmin(Boolean(obterAdminSessao()));
  }, []);

  useEffect(() => {
    atualizarSessao();
    window.addEventListener(EVENTO_SESSAO_ATUALIZADA, atualizarSessao);
    window.addEventListener('storage', atualizarSessao);
    return () => {
      window.removeEventListener(EVENTO_SESSAO_ATUALIZADA, atualizarSessao);
      window.removeEventListener('storage', atualizarSessao);
    };
  }, [atualizarSessao]);

  function handleSair() {
    salvarUsuarioAtivoSessao(null);
    navigate('/', { replace: true });
  }

  return (
    <>
      {/* Topbar exibida apenas em telas mobile */}
      <header className="meteoro-topbar-mobile">
        <span className="meteoro-topbar-brand">
          <i className="fa fa-bolt" aria-hidden="true" />
          METEORO
        </span>

        <nav className="meteoro-topbar-nav" aria-label="Navegação principal">
          <Link
            to="/"
            aria-current={pathname === '/' ? 'page' : undefined}
            className={`meteoro-topbar-link ${pathname === '/' ? 'active' : ''}`}
          >
            <i className="fa fa-th-large" aria-hidden="true" />
            <span>Ponto</span>
          </Link>

          {usuarioId && (
            <Link
              to="/membro"
              aria-current={pathname === '/membro' ? 'page' : undefined}
              className={`meteoro-topbar-link ${pathname === '/membro' ? 'active' : ''}`}
            >
              <i className="fa fa-user" aria-hidden="true" />
              <span>Membro</span>
            </Link>
          )}

          {isAdmin && (
            <Link
              to="/admin"
              aria-current={pathname === '/admin' ? 'page' : undefined}
              className={`meteoro-topbar-link ${pathname === '/admin' ? 'active' : ''}`}
            >
              <i className="fa fa-user-shield" aria-hidden="true" />
              <span>Admin</span>
            </Link>
          )}

          {usuarioId && (
            <button
              type="button"
              onClick={handleSair}
              className="meteoro-topbar-link"
            >
              <i className="fa fa-sign-out-alt" aria-hidden="true" />
              <span>Sair</span>
            </button>
          )}
        </nav>
      </header>

      {/* Sidebar exibida apenas em telas desktop */}
      <div className="meteoro-sidebar-desktop">
        <CDBSidebar
          textColor="#fff"
          backgroundColor="#ffa500"
          style={{
            minHeight: '100vh',
            height: '100%',
            alignSelf: 'stretch',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <CDBSidebarHeader prefix={<i className="fa fa-bars" aria-hidden="true" />}>
            METEORO
          </CDBSidebarHeader>

          <CDBSidebarContent style={{ flex: 1 }}>
            <CDBSidebarMenu>
              <Link to="/" aria-current={pathname === '/' ? 'page' : undefined}>
                <CDBSidebarMenuItem icon="th-large" iconSize="lg" active={pathname === '/'}>
                  Ponto Eletrônico
                </CDBSidebarMenuItem>
              </Link>

              {usuarioId && (
                <Link to="/membro" aria-current={pathname === '/membro' ? 'page' : undefined}>
                  <CDBSidebarMenuItem
                    icon="user"
                    iconSize="lg"
                    active={pathname === '/membro'}
                  >
                    Área do Membro
                  </CDBSidebarMenuItem>
                </Link>
              )}

              {isAdmin && (
                <Link to="/admin" aria-current={pathname === '/admin' ? 'page' : undefined}>
                  <CDBSidebarMenuItem
                    icon="user-shield"
                    iconSize="lg"
                    active={pathname === '/admin'}
                  >
                    Administração
                  </CDBSidebarMenuItem>
                </Link>
              )}

              {usuarioId && (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={handleSair}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') handleSair();
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <CDBSidebarMenuItem icon="sign-out-alt" iconSize="lg">
                    Sair
                  </CDBSidebarMenuItem>
                </div>
              )}
            </CDBSidebarMenu>
          </CDBSidebarContent>

          <CDBSidebarFooter style={{ textAlign: 'center', marginTop: 'auto' }}>
            <div
              className="sidebar-btn-wrapper"
              style={{ padding: '20px 5px' }}
            >
              Meteoro
            </div>
          </CDBSidebarFooter>
        </CDBSidebar>
      </div>
    </>
  );
};

export default Sidebar;