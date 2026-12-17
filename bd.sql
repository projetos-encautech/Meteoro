CREATE DATABASE IF NOT EXISTS meteoro
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE meteoro;

CREATE TABLE IF NOT EXISTS Usuario (
    Id INT AUTO_INCREMENT PRIMARY KEY,
    Email VARCHAR(255) NOT NULL UNIQUE,
    Nome VARCHAR(255) NOT NULL,
    Senha VARCHAR(255) NOT NULL,
    image_path VARCHAR(255) NULL,
    horas TIME NOT NULL DEFAULT '00:00:00',
    Cargo VARCHAR(255) NOT NULL,
    Departamento VARCHAR(255) NOT NULL DEFAULT 'Geral',
    estalecadas INT NOT NULL DEFAULT 0,
    isAdmin INT NOT NULL DEFAULT 0,
    esta_na_sede INT NOT NULL DEFAULT 0,
    leu_mensagem INT NULL DEFAULT 0,
    reset_token VARCHAR(10) NULL,
    reset_expires DATETIME NULL,
    ultima_meta_notificada_semana DATE NULL,
    ultima_pendencia_notificada_semana DATE NULL,
    primeiro_login TINYINT(1) NOT NULL DEFAULT 1,
    ultimo_reset_horas_em DATETIME NULL,
    ajuste_horas_semana_segundos INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_usuario_sede (esta_na_sede)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS Horarios (
    Id INT AUTO_INCREMENT PRIMARY KEY,
    Entrada DATETIME NOT NULL,
    Saida DATETIME NULL,
    IdUsuario INT NULL,
    aviso_ponto_aberto_enviado TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_horarios_usuario_saida (IdUsuario, Saida),
    INDEX idx_horarios_entrada (Entrada),
    CONSTRAINT fk_horarios_usuario
        FOREIGN KEY (IdUsuario) REFERENCES Usuario(Id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ConfiguracoesSistema (
    chave VARCHAR(64) NOT NULL PRIMARY KEY,
    valor VARCHAR(128) NOT NULL,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS LocaisPermitidos (
    Id INT AUTO_INCREMENT PRIMARY KEY,
    Nome VARCHAR(120) NOT NULL,
    Latitude DECIMAL(10, 7) NOT NULL,
    Longitude DECIMAL(10, 7) NOT NULL,
    RaioMetros INT NOT NULL DEFAULT 150,
    Ativo TINYINT(1) NOT NULL DEFAULT 1,
    CriadoEm TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    AtualizadoEm TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS LogsUsuario (
    Id BIGINT AUTO_INCREMENT PRIMARY KEY,
    UsuarioId INT NULL,
    Origem VARCHAR(64) NOT NULL,
    Acao VARCHAR(100) NOT NULL,
    Status VARCHAR(32) NOT NULL DEFAULT 'info',
    Detalhes JSON NULL,
    OcorridoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CriadoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_logs_usuario_id (UsuarioId),
    INDEX idx_logs_ocorrido_em (OcorridoEm),
    CONSTRAINT fk_logs_usuario
        FOREIGN KEY (UsuarioId) REFERENCES Usuario(Id)
        ON DELETE SET NULL
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS SemanasMeta (
    semana_inicio DATE NOT NULL PRIMARY KEY,
    meta_horas INT NOT NULL DEFAULT 4,
    motivo VARCHAR(120) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS PeriodosFerias (
    Id INT AUTO_INCREMENT PRIMARY KEY,
    IdUsuario INT NULL,
    data_inicio DATE NOT NULL,
    data_fim DATE NOT NULL,
    descricao VARCHAR(120) NULL,
    INDEX idx_ferias_usuario_datas (IdUsuario, data_inicio, data_fim),
    CONSTRAINT fk_ferias_usuario
        FOREIGN KEY (IdUsuario) REFERENCES Usuario(Id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS RelatoriosSemanaisGP (
    semana_inicio DATE NOT NULL PRIMARY KEY,
    enviado_em DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ResetsSemanais (
    semana_inicio DATE NOT NULL PRIMARY KEY,
    executado_em DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS Cargos (
    Id INT AUTO_INCREMENT PRIMARY KEY,
    Nome VARCHAR(255) NOT NULL UNIQUE,
    CriadoEm TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS Departamentos (
    Id INT AUTO_INCREMENT PRIMARY KEY,
    Nome VARCHAR(255) NOT NULL UNIQUE,
    CriadoEm TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;