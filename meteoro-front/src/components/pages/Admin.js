import React from "react";

const Perm = {
  u: "usuario",
};

export function checkPermissoes(path, p, configuracoesExtra) {
  if (p === null || p === undefined) {
    return false;
  }

  switch (path) {
    case "/admin":
      return p === Perm.u && Boolean(configuracoesExtra?.whatsapp_v2);
    default:
      return true;
  }
}

function Admin() {
  return <div>Admin</div>;
}

export default Admin;