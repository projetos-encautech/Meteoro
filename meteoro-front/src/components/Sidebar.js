import React from 'react';
import {
  CDBSidebar,
  CDBSidebarHeader,
  CDBSidebarMenuItem,
  CDBSidebarContent,
  CDBSidebarMenu,
  CDBSidebarFooter,
} from 'cdbreact';
import { Link, useLocation } from 'react-router-dom';
import './Sidebar.css';

const Sidebar = () => {
  const { pathname } = useLocation();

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
            className={`meteoro-topbar-link ${pathname === '/' ? 'active' : ''}`}
          >
            <i className="fa fa-th-large" aria-hidden="true" />
            <span>Ponto</span>
          </Link>
          <Link
            to="/admin"
            className={`meteoro-topbar-link ${pathname === '/admin' ? 'active' : ''}`}
          >
            <i className="fa fa-user-shield" aria-hidden="true" />
            <span>Admin</span>
          </Link>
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
          <CDBSidebarHeader prefix={<i className="fa fa-bars" />}>
            METEORO
          </CDBSidebarHeader>

          <CDBSidebarContent style={{ flex: 1 }}>
            <CDBSidebarMenu>
              <Link to="/">
                <CDBSidebarMenuItem icon="th-large" iconSize="lg">
                  Ponto Eletronico
                </CDBSidebarMenuItem>
              </Link>
              <Link to="/admin">
                <CDBSidebarMenuItem icon="user-shield" iconSize="lg">
                  Administração
                </CDBSidebarMenuItem>
              </Link>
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