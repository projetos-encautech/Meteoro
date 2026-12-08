import React from 'react';

const footerStyle = {
  backgroundColor: 'transparent',
  width: '100%',
  textAlign: 'center',
  padding: '12px 0',
  marginTop: 'auto',
};

const textStyle = {
  color: 'gray',
  margin: 0,
};

const FooterEncautech = () => {
  return (
    <footer style={footerStyle} className="d-flex justify-content-center align-items-center">
      <p style={textStyle}>Todos os direitos reservados a Encautech©</p>
    </footer>
  );
};

export default FooterEncautech;