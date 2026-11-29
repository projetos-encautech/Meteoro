import React from 'react';
import {
  CDBSidebar,
  CDBSidebarHeader,
  CDBSidebarMenuItem,
  CDBSidebarContent,
  CDBSidebarMenu,
  CDBSidebarFooter,
} from 'cdbreact';
import { Link } from 'react-router-dom';

const Sidebar = () => {
  return (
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
  );
};

export default Sidebar;