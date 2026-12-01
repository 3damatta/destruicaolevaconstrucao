# RASTREMEYTAL — SISTEMA INTELIGENTE DE VIDEOMONITORAMENTO YOLO E CONTROLE INDUSTRIAL 4.0
## Caldeiraria & Rastreabilidade de Peças Metálicas

> **Projeto:** Sistema de Controle de Produção e Videomonitoramento Industrial com IA (Ultralytics YOLO)  
> **Equipe:** Jacira Santos, Thalita Soares, Priscila Souza, Jhonata Oliveira, Juliano Ramos  
> **Orientação / Coordenação:** Prof. Anderson Batista  
> **Área:** Caldeiraria Industrial & Indústria 4.0  

---

## 📌 1. Visão Geral do Sistema

O **RASTREMEYTAL** resolve a ausência de rastreabilidade de peças metálicas na indústria, eliminando registros manuais suscetíveis a falhas e integrando **Visão Computacional Real com Python + Ultralytics YOLO + OpenCV**, controle metrológico óptico (`mm`, `cm` e diâmetro `Ø`) e travamento lógico **Poka-Yoke**.

---

## 🏭 2. Módulos do Sistema RASTREMEYTAL 4.0

| Módulo | Descrição Técnica |
| :--- | :--- |
| **1. IHM Tablet do Operador** | Identificação por crachá RFID / matrícula, seleção dinâmica de peças, geração de Serial e travamento **Poka-Yoke** com validação real de setor habilitado por operador. |
| **2. Videomonitoramento IA (Câmera Única YOLO)** | Estação óptica centralizada **CAM-01** integrada ao backend Python (`server.py` + `Ultralytics YOLO` + `OpenCV`), aferição dimensional em `mm`, `cm` e `Ø` e calibração óptica `px/mm`. |
| **3. Treinar Novas Peças (Estúdio YOLO)** | Cadastro de novas peças metálicas, captura/upload de fotos com desenho interativo de *Bounding Box* (e auto-detecção por IA) e treinamento real (`model.train`) do modelo YOLO pela própria interface! |
| **4. Monitores da Fábrica & Supervisão** | KPIs calculados dinamicamente em tempo real (etapas auditadas, % real de conformidade, tempo médio de ciclo e bloqueios Poka-Yoke) + acompanhamento dos 3 postos. |
| **5. Portal de Gestão (Restrito)** | Autenticação administrativa (`admin123`) para salvar tolerâncias nominais reais, cadastrar novos operadores e habilitar/bloquear credenciais Poka-Yoke. |
| **6. Central de Treinamento** | Trilha de 4 etapas, Quiz avaliativo completo de 4 questões e emissão de Certificado Oficial de Capacitação A4. |
| **7. Histórico & Rastreabilidade** | Busca dinâmica, persistência automática (`localStorage` + `data/rastremeytal_db.json`), exportação CSV para Excel e impressão corrigida do Laudo Técnico completo em A4. |

---

## 🚀 3. Como Abrir e Executar

1. **Execução Completa com Python + YOLO (Recomendado):**
   - Dê um duplo-clique em `ABRIR_SISTEMA.bat` (ou execute `.\.venv\Scripts\python.exe server.py`).
   - O sistema iniciará o servidor FastAPI + Ultralytics YOLO e abrirá automaticamente `http://localhost:8000` no navegador.
2. **Modo Simulador Local (Sem Servidor):**
   - Caso abra `index.html` diretamente no navegador sem o servidor Python ativo, a Dashboard opera automaticamente em **Modo Simulador 4.0** mantendo todos os fluxos de IHM, Poka-Yoke, Gestão e Auditoria funcionais.

---

## 📁 4. Estrutura de Arquivos

```text
RASTREYMETAL/
├── ABRIR_SISTEMA.bat           # Inicia o servidor Python YOLO e abre a Dashboard
├── server.py                   # Backend FastAPI + OpenCV + Ultralytics YOLO + Treinamento
├── index.html                  # Interface Industrial 4.0 (7 abas integradas)
├── style.css                   # Design System Industrial Dark Mode + Impressão A4
├── app.js                      # Lógica Poka-Yoke, Câmera YOLO, Dataset Builder e KPIs
├── requirements.txt            # Dependências Python do projeto
├── data/                       # Banco persistente JSON (rastremeytal_db.json)
├── models/                     # Pesos YOLO (.pt base e modelos treinados)
├── dataset/                    # Amostras anotadas e data.yaml para treino de novas peças
└── RASTREABILIDADE DE PEÇAS METALICAS/
    └── verificar_yolo.py       # Script de diagnóstico rápido de OpenCV/PyTorch/YOLO
```
