CREATE DATABASE IF NOT EXISTS meteoro
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE meteoro;

CREATE TABLE IF NOT EXISTS Usuario (
    Id INT AUTO_INCREMENT PRIMARY KEY,
    Email VARCHAR(255) UNIQUE NOT NULL,
    Nome VARCHAR(255) NOT NULL,
    Senha VARCHAR(255) NOT NULL,
    image_path VARCHAR(255) NULL,
    horas DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    Cargo VARCHAR(255) NOT NULL,
    Departamento VARCHAR(255) NOT NULL,
    estalecadas INT NOT NULL DEFAULT 0,
    isAdmin TINYINT(1) NOT NULL DEFAULT 0,
    esta_na_sede TINYINT(1) NOT NULL DEFAULT 0,
    leu_mensagem TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_usuario_horas (horas),
    INDEX idx_usuario_sede (esta_na_sede)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS Horarios (
    Id INT AUTO_INCREMENT PRIMARY KEY,
    Entrada DATETIME NOT NULL,
    Saida DATETIME NULL,
    IdUsuario INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_horarios_usuario_saida (IdUsuario, Saida),
    INDEX idx_horarios_entrada (Entrada),
    CONSTRAINT fk_horarios_usuario
        FOREIGN KEY (IdUsuario) REFERENCES Usuario(Id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
