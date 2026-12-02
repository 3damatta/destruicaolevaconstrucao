/**
 * ==============================================================================
 * RASTREMEYTAL 4.0 — SISTEMA INTELIGENTE DE VIDEOMONITORAMENTO YOLO & CONTROLE
 * Caldeiraria 4.0 & Rastreabilidade de Peças Metálicas
 *
 * Equipe: Jacira Santos, Thalita Soares, Priscila Souza, Jhonata Oliveira, Juliano Ramos
 * Coordenação / Orientador: Prof. Anderson Batista
 * ==============================================================================
 */

(function () {
    'use strict';

    const STORAGE_KEY = 'RASTREMEYTAL_STATE_V4';
    const API_BASE = window.location.protocol.startsWith('http')
        ? ''
        : 'http://localhost:8000';

    // ==========================================================================
    // 1. DADOS PADRÃO & ESTADO GLOBAL DA APLICAÇÃO
    // ==========================================================================
    function getDefaultSpecifications() {
        return {
            eixo: {
                key: 'eixo',
                name: 'Eixo Cônico Calandrado Ø45mm (Ref: TSEA-EX45)',
                shortName: 'Eixo Cônico Calandrado',
                ref: 'TSEA-EX45',
                nominalDia: 45.00,
                tolDia: 0.15,
                nominalLen: 150.00,
                tolLen: 0.50
            },
            flange: {
                key: 'flange',
                name: 'Flange Hidráulica de Transformador Ø120mm (Ref: TSEA-FL120)',
                shortName: 'Flange Hidráulica',
                ref: 'TSEA-FL120',
                nominalDia: 120.00,
                tolDia: 0.20,
                nominalLen: 35.00,
                tolLen: 0.30
            },
            barramento: {
                key: 'barramento',
                name: 'Barramento Metálico Condutor Ø80mm (Ref: TSEA-BM80)',
                shortName: 'Barramento Metálico Condutor',
                ref: 'TSEA-BM80',
                nominalDia: 80.00,
                tolDia: 0.15,
                nominalLen: 220.00,
                tolLen: 0.60
            },
            pino: {
                key: 'pino',
                name: 'Pino Guia Estrutural de Fixação Ø25mm (Ref: TSEA-PN25)',
                shortName: 'Pino Guia Estrutural',
                ref: 'TSEA-PN25',
                nominalDia: 25.00,
                tolDia: 0.10,
                nominalLen: 80.00,
                tolLen: 0.25
            }
        };
    }

    function getDefaultOperators() {
        return [
            { matricula: 'OP-1001', nome: 'Jacira Santos', cargo: 'Operadora Especialista de Caldeiraria', allowedSectors: [1, 2, 3], active: true },
            { matricula: 'OP-1002', nome: 'Thalita Soares', cargo: 'Operadora de Conformação & Corte', allowedSectors: [1, 2], active: true },
            { matricula: 'OP-1003', nome: 'Priscila Souza', cargo: 'Inspetora de Qualidade e Metrologia', allowedSectors: [3], active: true },
            { matricula: 'OP-1004', nome: 'Jhonata Oliveira', cargo: 'Operador CNC e Calandragem', allowedSectors: [1, 2], active: true },
            { matricula: 'OP-1005', nome: 'Juliano Ramos', cargo: 'Operador de Soldagem Automatizada', allowedSectors: [2], active: true }
        ];
    }

    function getDefaultLogs() {
        return [
            {
                serial: 'SN-RM-984198',
                piece: 'Eixo Cônico Calandrado Ø45mm',
                lote: 'LOT-RASTRE-2026-A9',
                sector: 'Setor 1 — Corte & Calandragem',
                operator: 'Jacira Santos (OP-1001)',
                start: '07:30:15',
                end: '07:31:22',
                cycle: '01:07',
                cycleSec: 67,
                measured: 'Ø 45.02 mm / 15.01 cm',
                status: 'CONFORME'
            },
            {
                serial: 'SN-RM-984198',
                piece: 'Eixo Cônico Calandrado Ø45mm',
                lote: 'LOT-RASTRE-2026-A9',
                sector: 'Setor 2 — Conformação & Solda',
                operator: 'Thalita Soares (OP-1002)',
                start: '07:32:00',
                end: '07:33:14',
                cycle: '01:14',
                cycleSec: 74,
                measured: 'Ø 45.03 mm / 15.00 cm',
                status: 'CONFORME'
            },
            {
                serial: 'SN-RM-984198',
                piece: 'Eixo Cônico Calandrado Ø45mm',
                lote: 'LOT-RASTRE-2026-A9',
                sector: 'Setor 3 — Controle de Qualidade',
                operator: 'Priscila Souza (OP-1003)',
                start: '07:34:10',
                end: '07:35:05',
                cycle: '00:55',
                cycleSec: 55,
                measured: 'Ø 45.01 mm / 15.00 cm',
                status: 'APROVADO EXPEDIÇÃO'
            }
        ];
    }

    const state = {
        soundEnabled: true,
        audioCtx: null,
        activeSectorId: 1,
        visionMode: 'simulator', // 'simulator' | 'browser_yolo' | 'backend_stream'
        webcamStream: null,
        yoloDetectInterval: null,
        yoloBusy: false,
        latestDetections: [],
        hudOverlaysVisible: true,
        defectSimulationActive: false,
        mgmtAuthenticated: false,
        backendOnline: false,
        activeModelName: 'yolo26n.pt',
        availableModels: ['yolo26n.pt', 'yolov8n.pt'],
        pxPerMm: 3.50,
        confThreshold: 0.35,
        pokaYokeBlocks: 0,
        activeVisionPieceKey: 'eixo',

        specifications: getDefaultSpecifications(),
        operators: getDefaultOperators(),
        traceabilityLogs: getDefaultLogs(),
        datasetCounts: {},
        datasetSamples: [],

        sectors: {
            1: {
                id: 1,
                name: 'Setor 1 — Corte & Calandragem',
                camId: 'CAM-01',
                unlocked: false,
                status: 'AGUARDANDO REGISTRO',
                operator: null,
                pieceType: 'eixo',
                lote: 'LOT-RASTRE-2026-B1',
                serial: 'SN-RM-984201',
                startTime: null,
                elapsedSeconds: 0,
                timerInterval: null,
                measuredDia: 45.02,
                measuredLen: 150.10,
                deviation: 0.02,
                isConform: true
            },
            2: {
                id: 2,
                name: 'Setor 2 — Conformação & Solda/Furação',
                camId: 'CAM-01',
                unlocked: false,
                status: 'AGUARDANDO REGISTRO',
                operator: null,
                pieceType: 'flange',
                lote: 'LOT-RASTRE-2026-B1',
                serial: 'SN-RM-984200',
                startTime: null,
                elapsedSeconds: 0,
                timerInterval: null,
                measuredDia: 120.03,
                measuredLen: 35.02,
                deviation: 0.03,
                isConform: true
            },
            3: {
                id: 3,
                name: 'Setor 3 — Acabamento & Controle de Qualidade',
                camId: 'CAM-01',
                unlocked: false,
                status: 'AGUARDANDO REGISTRO',
                operator: null,
                pieceType: 'barramento',
                lote: 'LOT-RASTRE-2026-B1',
                serial: 'SN-RM-984199',
                startTime: null,
                elapsedSeconds: 0,
                timerInterval: null,
                measuredDia: 80.01,
                measuredLen: 220.00,
                deviation: 0.01,
                isConform: true
            }
        }
    };

    // ==========================================================================
    // 2. NOTIFICAÇÕES TOAST & WEB AUDIO API INDUSTRIAL
    // ==========================================================================
    function showToast(message, type = 'info') {
        const container = document.getElementById('toastContainer');
        if (!container) return;
        const item = document.createElement('div');
        item.className = `toast-item ${type}`;
        item.textContent = message;
        container.appendChild(item);
        setTimeout(() => {
            item.style.opacity = '0';
            item.style.transition = 'opacity 0.3s ease';
            setTimeout(() => item.remove(), 320);
        }, 4000);
    }

    function initAudio() {
        if (!state.audioCtx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (AudioContext) state.audioCtx = new AudioContext();
        }
        if (state.audioCtx && state.audioCtx.state === 'suspended') {
            state.audioCtx.resume();
        }
    }

    function playSound(type) {
        if (!state.soundEnabled) return;
        try {
            initAudio();
            if (!state.audioCtx) return;
            const now = state.audioCtx.currentTime;
            const osc = state.audioCtx.createOscillator();
            const gain = state.audioCtx.createGain();
            osc.connect(gain);
            gain.connect(state.audioCtx.destination);

            if (type === 'beep') {
                osc.type = 'sine';
                osc.frequency.setValueAtTime(1046.5, now);
                gain.gain.setValueAtTime(0.11, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
                osc.start(now);
                osc.stop(now + 0.09);
            } else if (type === 'unlock') {
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(523.25, now);
                osc.frequency.setValueAtTime(659.25, now + 0.08);
                osc.frequency.setValueAtTime(783.99, now + 0.16);
                gain.gain.setValueAtTime(0.14, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
                osc.start(now);
                osc.stop(now + 0.28);
            } else if (type === 'finish') {
                osc.type = 'sine';
                osc.frequency.setValueAtTime(659.25, now);
                osc.frequency.setValueAtTime(880.00, now + 0.12);
                gain.gain.setValueAtTime(0.15, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
                osc.start(now);
                osc.stop(now + 0.36);
            } else if (type === 'alarm') {
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(480, now);
                osc.frequency.linearRampToValueAtTime(300, now + 0.28);
                gain.gain.setValueAtTime(0.18, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
                osc.start(now);
                osc.stop(now + 0.34);
            }
        } catch (e) {
            console.warn('Áudio indisponível:', e);
        }
    }

    // ==========================================================================
    // 3. PERSISTÊNCIA LOCALSTORAGE + SINCRONIZAÇÃO PYTHON BACKEND
    // ==========================================================================
    function savePersistedState() {
        try {
            const payload = {
                specifications: state.specifications,
                operators: state.operators,
                traceabilityLogs: state.traceabilityLogs,
                poka_yoke_blocks: state.pokaYokeBlocks,
                active_piece_key: state.activeVisionPieceKey,
                calibration: {
                    px_per_mm: state.pxPerMm,
                    conf_threshold: state.confThreshold
                }
            };
            localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));

            if (state.backendOnline) {
                fetch(`${API_BASE}/api/state/sync`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                }).catch(() => {});
            }
        } catch (e) {
            console.warn('Falha ao salvar estado:', e);
        }
    }

    function loadLocalState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (parsed.specifications && Object.keys(parsed.specifications).length > 0) {
                state.specifications = parsed.specifications;
            }
            if (Array.isArray(parsed.operators) && parsed.operators.length > 0) {
                state.operators = parsed.operators;
            }
            if (Array.isArray(parsed.traceabilityLogs)) {
                state.traceabilityLogs = parsed.traceabilityLogs;
            }
            if (typeof parsed.poka_yoke_blocks === 'number') {
                state.pokaYokeBlocks = parsed.poka_yoke_blocks;
            }
            if (parsed.calibration) {
                if (parsed.calibration.px_per_mm) state.pxPerMm = Number(parsed.calibration.px_per_mm);
                if (parsed.calibration.conf_threshold) state.confThreshold = Number(parsed.calibration.conf_threshold);
            }
        } catch (e) {
            console.warn('Erro ao ler estado local:', e);
        }
    }

    async function syncFromBackendOnBoot() {
        try {
            const res = await fetch(`${API_BASE}/api/state`);
            if (!res.ok) return;
            const data = await res.json();
            state.backendOnline = true;
            if (data.specifications && Object.keys(data.specifications).length > 0) {
                state.specifications = data.specifications;
            }
            if (Array.isArray(data.operators) && data.operators.length > 0) {
                state.operators = data.operators;
            }
            if (Array.isArray(data.traceabilityLogs) && data.traceabilityLogs.length > 0) {
                // Mescla mantendo logs locais se houver mais recentes
                if (!localStorage.getItem(STORAGE_KEY)) {
                    state.traceabilityLogs = data.traceabilityLogs;
                }
            }
            if (data.calibration) {
                state.pxPerMm = Number(data.calibration.px_per_mm || 3.50);
                state.confThreshold = Number(data.calibration.conf_threshold || 0.35);
            }
            if (typeof data.poka_yoke_blocks === 'number' && !localStorage.getItem(STORAGE_KEY)) {
                state.pokaYokeBlocks = data.poka_yoke_blocks;
            }

            refreshAllUI();
            await refreshDatasetSummary();
        } catch (_) {
            state.backendOnline = false;
        }
    }

    async function pollBackendStatus() {
        const dot = document.getElementById('yoloStatusDot');
        const label = document.getElementById('yoloBackendStatus');
        const pyStat = document.getElementById('statPythonState');
        const modelSel = document.getElementById('visionModelSelect');

        try {
            const res = await fetch(`${API_BASE}/api/status`);
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const info = await res.json();
            state.backendOnline = true;
            state.activeModelName = info.activeModel || 'yolo26n.pt';

            if (dot) {
                dot.style.backgroundColor = info.yoloAvailable ? 'var(--green-conform)' : 'var(--amber-warning)';
                dot.classList.add('pulsating');
            }
            if (label) {
                label.textContent = info.yoloAvailable
                    ? `ONLINE (${state.activeModelName})`
                    : 'PYTHON ATIVO (CARREGANDO YOLO)';
                label.className = 'status-value highlight-green';
            }
            if (pyStat) {
                pyStat.textContent = `Ativo (${info.device || 'CPU'})`;
                pyStat.style.color = 'var(--green-conform)';
            }
            const hudModel = document.getElementById('hudModelLabel');
            if (hudModel) hudModel.textContent = `MODELO IA: ${state.activeModelName}`;

            if (Array.isArray(info.availableModels) && modelSel) {
                const prev = modelSel.value;
                const sig = info.availableModels.join('|');
                if (modelSel.dataset.sig !== sig) {
                    modelSel.dataset.sig = sig;
                    modelSel.innerHTML = '';
                    info.availableModels.forEach(m => {
                        const opt = document.createElement('option');
                        opt.value = m;
                        opt.textContent = m === 'rastremeytal_custom.pt' ? `${m} (Treinado Peças)` : m;
                        modelSel.appendChild(opt);
                    });
                    modelSel.value = info.activeModel || prev;
                }
            }

            // Se estivermos no modo stream direto OpenCV, atualiza telemetria da câmera
            if (state.visionMode === 'backend_stream' && info.telemetry) {
                applyYoloTelemetryToSystem(info.telemetry);
            }
        } catch (_) {
            state.backendOnline = false;
            if (dot) {
                dot.style.backgroundColor = 'var(--amber-warning)';
                dot.classList.remove('pulsating');
            }
            if (label) {
                label.textContent = 'MODO SIMULADOR LOCAL';
                label.className = 'status-value';
                label.style.color = 'var(--amber-warning)';
            }
            if (pyStat) {
                pyStat.textContent = 'Offline (Abra via .bat)';
                pyStat.style.color = 'var(--amber-warning)';
            }
        }
    }

    // ==========================================================================
    // 4. RELÓGIO & FORMATADORES
    // ==========================================================================
    function getTimestamp() {
        const now = new Date();
        return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    }

    function updateClock() {
        const clockEl = document.getElementById('systemClock');
        if (clockEl) clockEl.textContent = getTimestamp();
    }

    function formatSeconds(totalSec) {
        const m = Math.floor(totalSec / 60);
        const s = totalSec % 60;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }

    function slugifyPiece(text) {
        return text
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '') || ('peca_' + Math.floor(Math.random() * 1000));
    }

    // ==========================================================================
    // 5. SINCRONIZAÇÃO DINÂMICA DE PEÇAS E OPERADORES EM TODA A INTERFACE
    // ==========================================================================
    function syncSectorNominalMeasurements(sectorId) {
        const sec = state.sectors[sectorId];
        const spec = state.specifications[sec.pieceType] || Object.values(state.specifications)[0];
        if (!spec) return;
        if (!state.defectSimulationActive && state.visionMode === 'simulator') {
            sec.measuredDia = Number((spec.nominalDia + 0.02).toFixed(2));
            sec.measuredLen = Number((spec.nominalLen + 0.05).toFixed(2));
            sec.deviation = Number((sec.measuredDia - spec.nominalDia).toFixed(2));
            sec.isConform = Math.abs(sec.deviation) <= spec.tolDia;
        }
    }

    function populatePieceSelects() {
        const selects = [
            document.getElementById('pieceTypeSelect'),
            document.getElementById('visionPieceSelect'),
            document.getElementById('datasetClassSelect')
        ];
        const entries = Object.entries(state.specifications);

        selects.forEach(sel => {
            if (!sel) return;
            const currentVal = sel.value;
            sel.innerHTML = '';
            entries.forEach(([key, spec]) => {
                const opt = document.createElement('option');
                opt.value = key;
                opt.textContent = spec.name || `${spec.shortName} Ø${spec.nominalDia}mm`;
                sel.appendChild(opt);
            });
            if (currentVal && state.specifications[currentVal]) {
                sel.value = currentVal;
            }
        });

        const ihmPiece = document.getElementById('pieceTypeSelect');
        if (ihmPiece && state.sectors[state.activeSectorId]) {
            const skey = state.sectors[state.activeSectorId].pieceType;
            if (state.specifications[skey]) ihmPiece.value = skey;
        }

        const visPiece = document.getElementById('visionPieceSelect');
        if (visPiece && state.specifications[state.activeVisionPieceKey]) {
            visPiece.value = state.activeVisionPieceKey;
        }

        renderRegisteredPiecesList();
        renderManagementSpecsTable();
    }

    function populateOperatorSelects() {
        const opSelect = document.getElementById('operatorSelect');
        const certSelect = document.getElementById('certOperatorSelect');

        if (opSelect) {
            const cur = opSelect.value;
            opSelect.innerHTML = '<option value="">Selecione o operador credenciado...</option>';
            state.operators.forEach(op => {
                const sectorsTxt = (op.allowedSectors || [1, 2, 3]).map(s => `S${s}`).join(',');
                const statusSuffix = op.active === false ? ' [BLOQUEADO]' : ` [Habilitado: ${sectorsTxt}]`;
                const opt = document.createElement('option');
                opt.value = op.matricula;
                opt.setAttribute('data-name', op.nome);
                opt.textContent = `${op.nome} (${op.matricula})${statusSuffix}`;
                opSelect.appendChild(opt);
            });
            if (cur) opSelect.value = cur;
        }

        if (certSelect) {
            const curCert = certSelect.value;
            certSelect.innerHTML = '';
            state.operators.forEach(op => {
                const opt = document.createElement('option');
                opt.value = op.nome;
                opt.textContent = `${op.nome} (${op.matricula})`;
                certSelect.appendChild(opt);
            });
            if (curCert) certSelect.value = curCert;
        }

        renderManagementOperatorsTable();
    }

    // ==========================================================================
    // 6. NAVEGAÇÃO ENTRE OS MÓDULOS
    // ==========================================================================
    function switchModuleTab(targetId) {
        const tabs = document.querySelectorAll('.nav-tab');
        const modules = document.querySelectorAll('.content-module');
        tabs.forEach(t => t.classList.toggle('active', t.getAttribute('data-target') === targetId));
        modules.forEach(m => m.classList.toggle('active', m.id === targetId));
        playSound('beep');
    }

    function initNavigation() {
        document.querySelectorAll('.nav-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                switchModuleTab(tab.getAttribute('data-target'));
            });
        });

        const btnGoTrain = document.getElementById('btnGoTrainFromVision');
        if (btnGoTrain) {
            btnGoTrain.addEventListener('click', () => switchModuleTab('module-piece-training'));
        }
    }

    // ==========================================================================
    // 7. MÓDULO 1: IHM TABLET DO OPERADOR & POKA-YOKE POR SETOR
    // ==========================================================================
    function switchIHMSector(sectorId) {
        state.activeSectorId = sectorId;
        document.querySelectorAll('.sector-btn').forEach(btn => {
            btn.classList.toggle('active', parseInt(btn.getAttribute('data-sector'), 10) === sectorId);
        });

        const navBadge = document.getElementById('ihmActiveSectorBadge');
        if (navBadge) navBadge.textContent = `Setor ${sectorId}`;

        const sector = state.sectors[sectorId];
        state.activeVisionPieceKey = sector.pieceType;

        const pieceSelect = document.getElementById('pieceTypeSelect');
        const visPieceSelect = document.getElementById('visionPieceSelect');
        const lotInput = document.getElementById('lotNumber');
        const serialInput = document.getElementById('serialNumber');
        const opSelect = document.getElementById('operatorSelect');
        const matInput = document.getElementById('operatorMatricula');

        if (pieceSelect && state.specifications[sector.pieceType]) pieceSelect.value = sector.pieceType;
        if (visPieceSelect && state.specifications[sector.pieceType]) visPieceSelect.value = sector.pieceType;
        if (lotInput) lotInput.value = sector.lote;
        if (serialInput) serialInput.value = sector.serial;

        if (sector.operator) {
            if (opSelect) opSelect.value = sector.operator.matricula;
            if (matInput) matInput.value = sector.operator.matricula;
        } else {
            if (opSelect) opSelect.value = '';
            if (matInput) matInput.value = '';
        }

        const camSectorLabel = document.getElementById('camActiveSectorLabel');
        if (camSectorLabel) camSectorLabel.textContent = `Monitorando Posto Ativo: ${sector.name}`;

        updateIHMVisualState();
        updateVisionHUD();
    }

    function updateIHMVisualState() {
        const sector = state.sectors[state.activeSectorId];
        const spec = state.specifications[sector.pieceType] || Object.values(state.specifications)[0];

        const lockBadge = document.getElementById('ihmLockBadge');
        const processBadge = document.getElementById('processStatusBadge');
        const btnStart = document.getElementById('btnStartProcess');
        const btnFinish = document.getElementById('btnFinishSector');
        const timerDigits = document.getElementById('ihmTimerDigits');
        const timerSubtext = document.getElementById('ihmTimerSubtext');
        const checkRfid = document.getElementById('checkRfid');
        const checkCam = document.getElementById('checkCam');
        const checkTol = document.getElementById('checkTol');

        if (sector.unlocked) {
            lockBadge.textContent = '🔓 MÁQUINA DESBLOQUEADA';
            lockBadge.className = 'badge-lock unlocked';
            if (checkRfid) {
                checkRfid.innerHTML = '<span>✅</span> Operador Habilitado no Setor';
                checkRfid.classList.add('active');
            }
            if (checkCam) {
                checkCam.innerHTML = '<span>✅</span> Câmera Inteligente CAM-01 Pronta';
                checkCam.classList.add('active');
            }
        } else {
            lockBadge.textContent = '🔒 MÁQUINA BLOQUEADA';
            lockBadge.className = 'badge-lock';
            if (checkRfid) {
                checkRfid.innerHTML = '<span>❌</span> Operador Habilitado no Setor';
                checkRfid.classList.remove('active');
            }
            if (checkCam) {
                checkCam.innerHTML = '<span>❌</span> Câmera Inteligente CAM-01 Pronta';
                checkCam.classList.remove('active');
            }
        }

        if (checkTol) {
            if (sector.unlocked && sector.isConform) {
                checkTol.innerHTML = '<span>✅</span> Tolerância Geométrica Conforme';
                checkTol.classList.add('active');
                checkTol.style.color = '';
            } else if (!sector.isConform) {
                checkTol.innerHTML = '<span>🚨</span> ALERTA: Cota Fora de Tolerância!';
                checkTol.classList.remove('active');
                checkTol.style.color = 'var(--red-alert)';
            } else {
                checkTol.innerHTML = '<span>❌</span> Tolerância Geométrica Conforme';
                checkTol.classList.remove('active');
                checkTol.style.color = '';
            }
        }

        processBadge.textContent = sector.status;
        if (sector.status === 'EM OPERAÇÃO') {
            processBadge.className = 'badge-lock unlocked';
            btnStart.disabled = true;
            btnFinish.disabled = false;
        } else if (sector.unlocked) {
            processBadge.className = 'badge-lock unlocked';
            btnStart.disabled = false;
            btnFinish.disabled = true;
        } else {
            processBadge.className = 'badge-lock';
            btnStart.disabled = true;
            btnFinish.disabled = true;
        }

        if (timerDigits) timerDigits.textContent = formatSeconds(sector.elapsedSeconds);
        if (timerSubtext) {
            timerSubtext.textContent = sector.startTime
                ? `Horário de Início do Posto: ${sector.startTime}`
                : 'Horário de Início do Posto: --:--:--';
        }

        const teleDia = document.getElementById('ihmTeleDia');
        const teleDiaSt = document.getElementById('ihmTeleDiaStatus');
        const teleLen = document.getElementById('ihmTeleLen');
        const teleLenSt = document.getElementById('ihmTeleLenStatus');
        const teleDev = document.getElementById('ihmTeleDev');
        const teleDevSt = document.getElementById('ihmTeleDevStatus');

        if (teleDia) teleDia.textContent = `${sector.measuredDia.toFixed(2)} mm`;
        if (teleDiaSt && spec) teleDiaSt.textContent = `Nominal: ${spec.nominalDia.toFixed(2)} mm`;
        if (teleLen) teleLen.textContent = `${(sector.measuredLen / 10).toFixed(2)} cm`;
        if (teleLenSt && spec) teleLenSt.textContent = `Nominal: ${spec.nominalLen.toFixed(1)} mm`;
        if (teleDev) {
            teleDev.textContent = `${sector.deviation >= 0 ? '+' : ''}${sector.deviation.toFixed(2)} mm`;
            teleDev.style.color = sector.isConform ? '#ffffff' : 'var(--red-alert)';
        }
        if (teleDevSt && spec) {
            teleDevSt.textContent = sector.isConform
                ? `Tolerância: ±${spec.tolDia.toFixed(2)} mm`
                : `EXCEDEU ±${spec.tolDia.toFixed(2)} mm!`;
            teleDevSt.style.color = sector.isConform ? 'var(--green-conform)' : 'var(--red-alert)';
        }
    }

    function initIHMModule() {
        document.querySelectorAll('.sector-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const sId = parseInt(btn.getAttribute('data-sector'), 10);
                switchIHMSector(sId);
                playSound('beep');
            });
        });

        const opSelect = document.getElementById('operatorSelect');
        const matInput = document.getElementById('operatorMatricula');
        if (opSelect && matInput) {
            opSelect.addEventListener('change', () => {
                matInput.value = opSelect.value;
                const opObj = state.operators.find(o => o.matricula === opSelect.value);
                if (opObj) {
                    const certName = document.getElementById('certStudentName');
                    const certSel = document.getElementById('certOperatorSelect');
                    if (certName) certName.textContent = opObj.nome;
                    if (certSel) certSel.value = opObj.nome;
                }
            });
        }

        const pieceSelect = document.getElementById('pieceTypeSelect');
        if (pieceSelect) {
            pieceSelect.addEventListener('change', () => {
                const sec = state.sectors[state.activeSectorId];
                sec.pieceType = pieceSelect.value;
                state.activeVisionPieceKey = pieceSelect.value;
                const visPiece = document.getElementById('visionPieceSelect');
                if (visPiece) visPiece.value = pieceSelect.value;
                syncSectorNominalMeasurements(state.activeSectorId);
                updateIHMVisualState();
                updateVisionHUD();
                updateSupervisorModule();
                savePersistedState();
            });
        }

        // Simulação inteligente de Crachá RFID (seleciona colaborador habilitado para o setor ativo)
        const btnRfid = document.getElementById('btnRfidSim');
        if (btnRfid) {
            btnRfid.addEventListener('click', () => {
                const validOps = state.operators.filter(
                    o => o.active !== false && (o.allowedSectors || [1, 2, 3]).includes(state.activeSectorId)
                );
                const pool = validOps.length > 0 ? validOps : state.operators;
                const picked = pool[Math.floor(Math.random() * pool.length)];
                if (!picked) return;
                if (opSelect) opSelect.value = picked.matricula;
                if (matInput) matInput.value = picked.matricula;
                const certName = document.getElementById('certStudentName');
                if (certName) certName.textContent = picked.nome;
                playSound('beep');
                showToast(`⚡ Crachá RFID lido: ${picked.nome} (${picked.matricula})`, 'info');
                addSupervisorLog(`⚡ Crachá RFID lido no Setor ${state.activeSectorId}: ${picked.nome} (${picked.matricula}).`);
            });
        }

        // Gerar Novo Serial
        const btnNewSerial = document.getElementById('btnNewSerial');
        const serialInput = document.getElementById('serialNumber');
        if (btnNewSerial && serialInput) {
            btnNewSerial.addEventListener('click', () => {
                const nextNum = Math.floor(100000 + Math.random() * 900000);
                serialInput.value = `SN-RM-${nextNum}`;
                playSound('beep');
            });
        }

        // Desbloquear Máquina com validação completa Poka-Yoke (Operador + Status + Permissão de Setor)
        const btnUnlock = document.getElementById('btnUnlockMachine');
        if (btnUnlock) {
            btnUnlock.addEventListener('click', () => {
                const opVal = opSelect ? opSelect.value : '';
                if (!opVal) {
                    state.pokaYokeBlocks++;
                    updateKPIs();
                    savePersistedState();
                    playSound('alarm');
                    showToast('🛡️ BLOQUEIO POKA-YOKE: Passe o Crachá RFID ou selecione um operador credenciado!', 'danger');
                    addSupervisorLog(`🚨 BLOQUEIO POKA-YOKE no Posto ${state.activeSectorId}: tentativa de desbloqueio sem operador identificado.`);
                    return;
                }

                const opObj = state.operators.find(o => o.matricula === opVal);
                if (!opObj || opObj.active === false) {
                    state.pokaYokeBlocks++;
                    updateKPIs();
                    savePersistedState();
                    playSound('alarm');
                    showToast(`🛡️ BLOQUEIO POKA-YOKE: Credencial ${opVal} está inativa/bloqueada pela Gestão!`, 'danger');
                    addSupervisorLog(`🚨 BLOQUEIO POKA-YOKE: operador bloqueado (${opVal}) tentou operar no Posto ${state.activeSectorId}.`);
                    return;
                }

                const allowed = opObj.allowedSectors || [1, 2, 3];
                if (!allowed.includes(state.activeSectorId)) {
                    state.pokaYokeBlocks++;
                    updateKPIs();
                    savePersistedState();
                    playSound('alarm');
                    showToast(
                        `🛡️ BLOQUEIO POKA-YOKE: ${opObj.nome} só possui habilitação para Setor(es) ${allowed.join(', ')}!`,
                        'danger'
                    );
                    addSupervisorLog(
                        `🚨 BLOQUEIO POKA-YOKE: ${opObj.nome} (${opObj.matricula}) não é habilitado no Setor ${state.activeSectorId}.`
                    );
                    return;
                }

                const sector = state.sectors[state.activeSectorId];
                sector.operator = { matricula: opObj.matricula, nome: opObj.nome };
                sector.pieceType = document.getElementById('pieceTypeSelect').value;
                sector.lote = document.getElementById('lotNumber').value.trim() || 'LOT-RASTRE-2026-B1';
                sector.serial = document.getElementById('serialNumber').value.trim() || 'SN-RM-984201';
                sector.unlocked = true;
                sector.status = 'DESBLOQUEADA (PRONTA)';
                state.activeVisionPieceKey = sector.pieceType;
                syncSectorNominalMeasurements(sector.id);

                updateIHMVisualState();
                updateVisionHUD();
                updateSupervisorModule();
                playSound('unlock');
                showToast(`🔓 Posto ${sector.id} liberado para ${opObj.nome}!`, 'success');
                addSupervisorLog(`🔓 Posto ${sector.id} desbloqueado por ${opObj.nome} (${opObj.matricula}) para a peça ${sector.serial}.`);
            });
        }

        // Iniciar Processamento
        const btnStart = document.getElementById('btnStartProcess');
        if (btnStart) {
            btnStart.addEventListener('click', () => {
                const sector = state.sectors[state.activeSectorId];
                if (!sector.unlocked) return;

                sector.status = 'EM OPERAÇÃO';
                sector.startTime = getTimestamp();
                sector.elapsedSeconds = 0;

                if (sector.timerInterval) clearInterval(sector.timerInterval);
                sector.timerInterval = setInterval(() => {
                    sector.elapsedSeconds++;
                    const timerDigits = document.getElementById('ihmTimerDigits');
                    if (timerDigits && state.activeSectorId === sector.id) {
                        timerDigits.textContent = formatSeconds(sector.elapsedSeconds);
                    }
                    updateSupervisorProgress(sector.id, sector.elapsedSeconds);
                }, 1000);

                updateIHMVisualState();
                updateSupervisorModule();
                playSound('beep');
                showToast(`▶️ Usinagem/Inspeção iniciada no Setor ${sector.id}`, 'info');
                addSupervisorLog(`▶️ Processamento INICIADO no Posto ${sector.id} às ${sector.startTime} na peça ${sector.serial}.`);
            });
        }

        // Finalizar Processo & Entregar ao Próximo Setor
        const btnFinish = document.getElementById('btnFinishSector');
        if (btnFinish) {
            btnFinish.addEventListener('click', () => {
                const sector = state.sectors[state.activeSectorId];
                if (sector.status !== 'EM OPERAÇÃO') return;

                const finishTime = getTimestamp();
                const elapsed = Math.max(1, sector.elapsedSeconds);
                const cycleText = formatSeconds(elapsed);
                clearInterval(sector.timerInterval);

                const spec = state.specifications[sector.pieceType] || { shortName: sector.pieceType, nominalDia: 45 };
                const statusLabel = !sector.isConform
                    ? 'NÃO CONFORME'
                    : (sector.id === 3 ? 'APROVADO EXPEDIÇÃO' : 'CONFORME');

                const newLog = {
                    serial: sector.serial,
                    piece: `${spec.shortName || spec.name} Ø${spec.nominalDia}mm`,
                    lote: sector.lote,
                    sector: sector.name,
                    operator: `${sector.operator.nome} (${sector.operator.matricula})`,
                    start: sector.startTime,
                    end: finishTime,
                    cycle: cycleText,
                    cycleSec: elapsed,
                    measured: `Ø ${sector.measuredDia.toFixed(2)} mm / ${(sector.measuredLen / 10).toFixed(2)} cm`,
                    status: statusLabel
                };

                state.traceabilityLogs.unshift(newLog);
                renderTraceabilityTable(document.getElementById('auditSearchInput')?.value || '');
                updateKPIs();
                savePersistedState();

                if (!sector.isConform) {
                    playSound('alarm');
                    showToast(
                        `🚨 Peça ${sector.serial} registrada como NÃO CONFORME e retida pelo controle metrológico!`,
                        'danger'
                    );
                    addSupervisorLog(
                        `🚨 Peça ${sector.serial} RETIDA por NÃO CONFORMIDADE dimensional no Posto ${sector.id} (${newLog.measured}).`
                    );
                    sector.status = 'RETIDA (NÃO CONFORME)';
                    sector.unlocked = false;
                    updateIHMVisualState();
                    updateSupervisorModule();
                    return;
                }

                playSound('finish');
                showToast(`✅ Etapa concluída (${cycleText})! Peça ${sector.serial} registrada.`, 'success');
                addSupervisorLog(
                    `🏁 Posto ${sector.id} CONCLUÍDO por ${sector.operator.nome} às ${finishTime} (Ciclo: ${cycleText}).`
                );

                sector.status = 'CONCLUÍDO (ENTREGUE)';
                sector.unlocked = false;
                updateIHMVisualState();
                updateSupervisorModule();

                if (sector.id < 3) {
                    const nextId = sector.id + 1;
                    state.sectors[nextId].serial = sector.serial;
                    state.sectors[nextId].lote = sector.lote;
                    state.sectors[nextId].pieceType = sector.pieceType;
                    syncSectorNominalMeasurements(nextId);
                    setTimeout(() => switchIHMSector(nextId), 550);
                }
            });
        }
    }

    // ==========================================================================
    // 8. MÓDULO 2: CÂMERA ÚNICA INTELIGENTE (CAM-01 + PYTHON YOLO)
    // ==========================================================================
    let scanAngle = 0;

    function updateVisionHUD() {
        const pieceKey = state.activeVisionPieceKey || state.sectors[state.activeSectorId].pieceType;
        const spec = state.specifications[pieceKey] || Object.values(state.specifications)[0];
        const sec = state.sectors[state.activeSectorId];
        if (!spec) return;

        const targetLbl = document.getElementById('hudTargetPieceLabel');
        if (targetLbl) {
            targetLbl.textContent = `PEÇA ALVO: ${(spec.shortName || spec.name).toUpperCase()} Ø${spec.nominalDia.toFixed(2)}mm (±${spec.tolDia.toFixed(2)}mm)`;
        }

        const diaEl = document.getElementById('cam1DiaVal');
        const lenEl = document.getElementById('cam1LenVal');
        const devEl = document.getElementById('cam1DevVal');
        const badgeEl = document.getElementById('cam1Badge');
        const cardEl = document.getElementById('camCard1');

        if (diaEl) diaEl.textContent = `${sec.measuredDia.toFixed(2)} mm`;
        if (lenEl) lenEl.textContent = `${(sec.measuredLen / 10).toFixed(2)} cm`;
        if (devEl) {
            devEl.textContent = `${sec.deviation >= 0 ? '+' : ''}${sec.deviation.toFixed(2)} mm`;
            devEl.style.color = sec.isConform ? '#ffffff' : 'var(--red-alert)';
        }
        if (badgeEl) {
            if (sec.isConform) {
                badgeEl.textContent = `CONFORME (±${spec.tolDia.toFixed(2)} mm)`;
                badgeEl.className = 'feed-result-badge conform';
            } else {
                badgeEl.textContent = `NÃO CONFORME (${sec.deviation >= 0 ? '+' : ''}${sec.deviation.toFixed(2)} mm)`;
                badgeEl.className = 'feed-result-badge non-conform';
            }
        }
        if (cardEl) {
            cardEl.classList.toggle('defect-alert', !sec.isConform);
        }

        const statScale = document.getElementById('statPxPerMm');
        if (statScale) statScale.textContent = `${state.pxPerMm.toFixed(2)} px/mm`;
    }

    function applyYoloTelemetryToSystem(telemetry) {
        if (!telemetry) return;
        const fpsBadge = document.getElementById('yoloFpsBadge');
        const detClassEl = document.getElementById('cam1DetectedClass');
        const statConf = document.getElementById('statYoloConf');
        const statMs = document.getElementById('statYoloMs');

        if (fpsBadge) {
            fpsBadge.textContent = `YOLO ${state.activeModelName} | ${telemetry.inferenceMs || 0} ms`;
        }
        if (statMs) statMs.textContent = `${telemetry.inferenceMs || 0} ms`;

        if (telemetry.detected) {
            const confPct = Math.round((telemetry.confidence || 0) * 100);
            if (detClassEl) {
                detClassEl.textContent = `${String(telemetry.detectedClass).toUpperCase()} (${confPct}%)`;
                detClassEl.style.color = 'var(--green-conform)';
            }
            if (statConf) statConf.textContent = `${confPct}%`;

            // Se a classe detectada pelo YOLO existir nas peças cadastradas, seleciona automaticamente!
            const detKey = String(telemetry.detectedClass || '').toLowerCase();
            if (state.specifications[detKey]) {
                state.activeVisionPieceKey = detKey;
                const visSel = document.getElementById('visionPieceSelect');
                if (visSel) visSel.value = detKey;
            }

            if (!state.defectSimulationActive) {
                const sec = state.sectors[state.activeSectorId];
                const spec = state.specifications[state.activeVisionPieceKey] || Object.values(state.specifications)[0];
                sec.measuredDia = Number(telemetry.measuredDiaMm || spec.nominalDia);
                sec.measuredLen = Number(telemetry.measuredLenMm || spec.nominalLen);
                sec.deviation = Number((sec.measuredDia - spec.nominalDia).toFixed(2));
                sec.isConform = Math.abs(sec.deviation) <= spec.tolDia;
                updateIHMVisualState();
                updateVisionHUD();
                updateSupervisorModule();
            }
        } else {
            if (detClassEl) {
                detClassEl.textContent = 'NENHUM OBJETO ENQUADRADO';
                detClassEl.style.color = 'var(--amber-warning)';
            }
            if (statConf) statConf.textContent = '0%';
        }
    }

    function renderSingleSimulatorLoop() {
        scanAngle += 0.03;
        const c1 = document.getElementById('canvasCam1');
        if (c1 && state.visionMode === 'simulator') {
            const ctx = c1.getContext('2d');
            const w = c1.width;
            const h = c1.height;

            ctx.fillStyle = '#060a12';
            ctx.fillRect(0, 0, w, h);

            // Malha metrológica
            ctx.strokeStyle = 'rgba(0, 210, 255, 0.08)';
            ctx.lineWidth = 1;
            for (let x = 0; x < w; x += 40) {
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, h);
                ctx.stroke();
            }
            for (let y = 0; y < h; y += 40) {
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(w, y);
                ctx.stroke();
            }

            const cx = w / 2;
            const cy = h / 2;
            const pieceKey = state.activeVisionPieceKey || 'eixo';
            const spec = state.specifications[pieceKey] || Object.values(state.specifications)[0];
            const sec = state.sectors[state.activeSectorId];

            // Desenha representação metálica adaptativa conforme a peça selecionada
            const boxW = Math.min(440, Math.max(150, spec.nominalLen * 1.9));
            const boxH = Math.min(240, Math.max(90, spec.nominalDia * 1.8));
            const bx = cx - boxW / 2;
            const by = cy - boxH / 2;

            const grad = ctx.createLinearGradient(bx, by, bx + boxW, by + boxH);
            grad.addColorStop(0, '#334155');
            grad.addColorStop(0.5, '#94a3b8');
            grad.addColorStop(1, '#1e293b');
            ctx.fillStyle = grad;

            if (pieceKey === 'flange') {
                const r = Math.min(130, boxH * 0.6);
                ctx.beginPath();
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#060a12';
                ctx.beginPath();
                ctx.arc(cx, cy, r * 0.38, 0, Math.PI * 2);
                ctx.fill();
                for (let i = 0; i < 4; i++) {
                    const ang = (Math.PI / 2) * i + scanAngle * 0.15;
                    ctx.beginPath();
                    ctx.arc(cx + Math.cos(ang) * (r * 0.7), cy + Math.sin(ang) * (r * 0.7), 12, 0, Math.PI * 2);
                    ctx.fill();
                }
            } else {
                ctx.beginPath();
                ctx.roundRect(bx, by, boxW, boxH, 12);
                ctx.fill();
            }

            // Bounding Box Estilo YOLO em tempo real
            const bboxColor = sec.isConform ? '#00e676' : '#ff1744';
            ctx.strokeStyle = bboxColor;
            ctx.lineWidth = 2.5;
            ctx.strokeRect(bx - 12, by - 12, boxW + 24, boxH + 24);

            // Label estilo YOLO no topo da caixa
            const labelTxt = `YOLO [${pieceKey.toUpperCase()}] 99% | Ø ${sec.measuredDia.toFixed(2)}mm`;
            ctx.fillStyle = 'rgba(10, 14, 22, 0.9)';
            ctx.fillRect(bx - 12, by - 40, 340, 26);
            ctx.fillStyle = bboxColor;
            ctx.font = 'bold 14px "JetBrains Mono", monospace';
            ctx.fillText(labelTxt, bx - 4, by - 22);

            // Feixe laser óptico de varredura
            const laserY = (cy - boxH / 2 - 15) + ((Math.sin(scanAngle * 1.4) + 1) / 2) * (boxH + 30);
            ctx.strokeStyle = '#ff1744';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(bx - 35, laserY);
            ctx.lineTo(bx + boxW + 35, laserY);
            ctx.stroke();
        }
        requestAnimationFrame(renderSingleSimulatorLoop);
    }

    function drawBrowserYoloDetections(detections, videoW, videoH) {
        const overlay = document.getElementById('yoloOverlayCanvas');
        if (!overlay) return;
        overlay.width = videoW || 640;
        overlay.height = videoH || 480;
        const ctx = overlay.getContext('2d');
        ctx.clearRect(0, 0, overlay.width, overlay.height);

        (detections || []).forEach(det => {
            const [x1, y1, x2, y2] = det.bbox;
            const color = det.isConform ? '#00e676' : '#ff1744';
            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);

            const title = `${String(det.className).toUpperCase()} ${(det.confidence * 100).toFixed(0)}% | Ø ${det.diaMm.toFixed(2)}mm`;
            ctx.font = 'bold 14px "JetBrains Mono", monospace';
            const tw = ctx.measureText(title).width;
            const ty = Math.max(26, y1 - 8);
            ctx.fillStyle = 'rgba(10, 14, 22, 0.88)';
            ctx.fillRect(x1, ty - 20, tw + 16, 24);
            ctx.fillStyle = color;
            ctx.fillText(title, x1 + 8, ty - 3);
        });
    }

    async function stopAllLiveCameras() {
        if (state.yoloDetectInterval) {
            clearInterval(state.yoloDetectInterval);
            state.yoloDetectInterval = null;
        }
        if (state.webcamStream) {
            state.webcamStream.getTracks().forEach(t => t.stop());
            state.webcamStream = null;
        }
        const mjpeg = document.getElementById('backendMjpegStream');
        if (mjpeg) mjpeg.removeAttribute('src');

        if (state.backendOnline && state.visionMode === 'backend_stream') {
            await fetch(`${API_BASE}/api/camera/stop`, { method: 'POST' }).catch(() => {});
        }
    }

    // Auxiliar: mede brilho médio (0..255) do vídeo para detectar câmera virtual/fantasma preta!
    function checkVideoElementBrightness(videoEl) {
        try {
            if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) return 0;
            const c = document.createElement('canvas');
            c.width = 48;
            c.height = 36;
            const ctx = c.getContext('2d');
            ctx.drawImage(videoEl, 0, 0, 48, 36);
            const data = ctx.getImageData(0, 0, 48, 36).data;
            let sum = 0;
            const pixels = data.length / 4;
            for (let i = 0; i < data.length; i += 4) {
                sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
            }
            return sum / Math.max(1, pixels);
        } catch (_) {
            return 10;
        }
    }

    async function refreshCameraDeviceDropdown() {
        const sel = document.getElementById('datasetCameraSourceSelect');
        if (!sel || !navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const cams = devices.filter(d => d.kind === 'videoinput' && d.deviceId);
            const prev = sel.value;
            // Remove opções web:* antigas para recriar atualizadas
            Array.from(sel.options).forEach(opt => {
                if (opt.value.startsWith('web:')) opt.remove();
            });
            cams.forEach((cam, idx) => {
                const opt = document.createElement('option');
                opt.value = `web:${cam.deviceId}`;
                opt.textContent = `📷 Navegador: ${cam.label || ('Webcam #' + (idx + 1))}`;
                sel.appendChild(opt);
            });
            if (prev && Array.from(sel.options).some(o => o.value === prev)) {
                sel.value = prev;
            }
        } catch (_) {}
    }

    async function attachStreamAndPlay(videoEl, constraints) {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        videoEl.srcObject = stream;
        videoEl.muted = true;
        videoEl.playsInline = true;
        try {
            await videoEl.play();
        } catch (_) {}
        // Aguarda os primeiros frames reais serem decodificados
        for (let i = 0; i < 12; i++) {
            if (videoEl.readyState >= 2 && videoEl.videoWidth > 0) break;
            await new Promise(r => setTimeout(r, 80));
        }
        await new Promise(r => setTimeout(r, 250));
        return stream;
    }

    async function openSmartWebcamStream(videoEl, specificDeviceId = null) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error('Navegador sem suporte a getUserMedia (use HTTPS/localhost ou modo OpenCV).');
        }

        if (specificDeviceId) {
            const stream = await attachStreamAndPlay(videoEl, {
                video: { deviceId: { exact: specificDeviceId }, width: { ideal: 640 }, height: { ideal: 480 } }
            });
            await refreshCameraDeviceDropdown();
            return { stream, brightness: checkVideoElementBrightness(videoEl) };
        }

        // 1ª tentativa: câmera padrão
        let stream = await attachStreamAndPlay(videoEl, {
            video: { width: { ideal: 640 }, height: { ideal: 480 } }
        });
        await refreshCameraDeviceDropdown();

        let brightness = checkVideoElementBrightness(videoEl);
        if (brightness >= 1.8) {
            return { stream, brightness };
        }

        // Se a câmera padrão veio preta (ex.: câmera virtual no índice 0), testa automaticamente as demais câmeras físicas!
        const devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.deviceId);
        // Prioriza câmeras cujo nome NÃO seja virtual
        devices.sort((a, b) => {
            const va = /virtual|obs|droidcam|iriun/i.test(a.label || '') ? 1 : 0;
            const vb = /virtual|obs|droidcam|iriun/i.test(b.label || '') ? 1 : 0;
            return va - vb;
        });

        const currentTrackId = stream.getVideoTracks()[0]?.getSettings?.()?.deviceId;
        for (const dev of devices) {
            if (dev.deviceId === currentTrackId) continue;
            stream.getTracks().forEach(t => t.stop());
            try {
                stream = await attachStreamAndPlay(videoEl, {
                    video: { deviceId: { exact: dev.deviceId }, width: { ideal: 640 }, height: { ideal: 480 } }
                });
                brightness = checkVideoElementBrightness(videoEl);
                if (brightness >= 1.8) {
                    return { stream, brightness, label: dev.label };
                }
            } catch (_) {}
        }

        return { stream, brightness };
    }

    async function setVisionMode(mode) {
        if (typeof stopDatasetCamera === 'function' && annotState.camActive) {
            await stopDatasetCamera();
        }
        await stopAllLiveCameras();
        state.visionMode = mode;

        const cSim = document.getElementById('canvasCam1');
        const vWeb = document.getElementById('webcamVideo1');
        const cOvr = document.getElementById('yoloOverlayCanvas');
        const imgMjpeg = document.getElementById('backendMjpegStream');
        const fpsBadge = document.getElementById('yoloFpsBadge');
        const detClassEl = document.getElementById('cam1DetectedClass');

        document.getElementById('btnModeBrowserYolo')?.classList.toggle('active-mode', mode === 'browser_yolo');
        document.getElementById('btnModeBackendStream')?.classList.toggle('active-mode', mode === 'backend_stream');
        document.getElementById('btnModeSimulator')?.classList.toggle('active-mode', mode === 'simulator');

        if (mode === 'simulator') {
            if (cSim) cSim.style.display = 'block';
            if (vWeb) vWeb.style.display = 'none';
            if (cOvr) cOvr.style.display = 'none';
            if (imgMjpeg) imgMjpeg.style.display = 'none';
            if (fpsBadge) fpsBadge.textContent = '60 FPS | SIMULADOR';
            if (detClassEl) {
                detClassEl.textContent = 'SIMULAÇÃO ÓPTICA ATIVA';
                detClassEl.style.color = 'var(--cyan-accent)';
            }
            syncSectorNominalMeasurements(state.activeSectorId);
            updateIHMVisualState();
            updateVisionHUD();
            return;
        }

        if (mode === 'browser_yolo') {
            try {
                if (cSim) cSim.style.display = 'none';
                if (imgMjpeg) imgMjpeg.style.display = 'none';
                if (vWeb) vWeb.style.display = 'block';
                if (cOvr) cOvr.style.display = 'block';

                const { stream, brightness } = await openSmartWebcamStream(vWeb);
                if (brightness < 1.5 && state.backendOnline) {
                    stream.getTracks().forEach(t => t.stop());
                    showToast('Webcam padrão sem sinal — alternando automaticamente para Câmera Direta OpenCV!', 'info');
                    return setVisionMode('backend_stream');
                }
                state.webcamStream = stream;
                showToast('📷 Webcam ativada! Processando frames com Ultralytics YOLO.', 'success');
                addSupervisorLog('📹 Câmera CAM-01 conectada à Webcam com inferência Python YOLO em tempo real.');

                const captureCanvas = document.createElement('canvas');
                state.yoloDetectInterval = setInterval(async () => {
                    if (state.yoloBusy || state.visionMode !== 'browser_yolo' || !vWeb || vWeb.readyState < 2) return;
                    if (!state.backendOnline) {
                        if (fpsBadge) fpsBadge.textContent = 'WEBCAM (INICIE O .BAT P/ YOLO)';
                        return;
                    }
                    state.yoloBusy = true;
                    try {
                        const vw = vWeb.videoWidth || 640;
                        const vh = vWeb.videoHeight || 480;
                        captureCanvas.width = vw;
                        captureCanvas.height = vh;
                        captureCanvas.getContext('2d').drawImage(vWeb, 0, 0, vw, vh);
                        const b64 = captureCanvas.toDataURL('image/jpeg', 0.78);

                        const res = await fetch(`${API_BASE}/api/yolo/detect-frame`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                imageBase64: b64,
                                activePieceKey: state.activeVisionPieceKey,
                                pxPerMm: state.pxPerMm,
                                confThreshold: state.confThreshold
                            })
                        });
                        if (res.ok) {
                            const data = await res.json();
                            state.latestDetections = data.detections || [];
                            drawBrowserYoloDetections(state.latestDetections, vw, vh);
                            applyYoloTelemetryToSystem(data.telemetry);
                        }
                    } catch (_) {
                        // ignora falha transitória de frame
                    } finally {
                        state.yoloBusy = false;
                    }
                }, 220);
            } catch (err) {
                if (state.backendOnline) {
                    showToast('Alternando automaticamente para Câmera Python OpenCV...', 'info');
                    return setVisionMode('backend_stream');
                }
                showToast('Não foi possível acessar a Webcam: ' + err.message, 'danger');
                return setVisionMode('simulator');
            }
            return;
        }

        if (mode === 'backend_stream') {
            if (!state.backendOnline) {
                showToast('Servidor Python offline! Abra pelo ABRIR_SISTEMA.bat para usar o OpenCV + YOLO.', 'warning');
                return setVisionMode('simulator');
            }
            try {
                const res = await fetch(`${API_BASE}/api/camera/start?cameraIndex=-1`, { method: 'POST' });
                const data = await res.json();
                if (!data.ok) {
                    showToast(data.message || 'Nenhuma câmera encontrada no OpenCV.', 'danger');
                    return setVisionMode('simulator');
                }
                if (cSim) cSim.style.display = 'none';
                if (vWeb) vWeb.style.display = 'none';
                if (cOvr) cOvr.style.display = 'none';
                if (imgMjpeg) {
                    imgMjpeg.src = `${API_BASE}/api/camera/stream?t=${Date.now()}`;
                    imgMjpeg.style.display = 'block';
                }
                showToast(`🐍 Câmera física (Índice ${data.cameraIndex}) conectada ao OpenCV + YOLO!`, 'success');
                addSupervisorLog(`📹 Câmera CAM-01 operando via Python OpenCV (Índice ${data.cameraIndex}) + YOLO.`);
            } catch (err) {
                showToast('Erro ao iniciar câmera OpenCV: ' + err.message, 'danger');
                return setVisionMode('simulator');
            }
        }
    }

    function toggleDefectSimulation() {
        const btn = document.getElementById('btnSimulateDefect');
        const sec = state.sectors[state.activeSectorId];
        const spec = state.specifications[sec.pieceType] || Object.values(state.specifications)[0];

        state.defectSimulationActive = !state.defectSimulationActive;

        if (state.defectSimulationActive) {
            const forcedDev = Number((spec.tolDia + 0.33).toFixed(2));
            sec.measuredDia = Number((spec.nominalDia + forcedDev).toFixed(2));
            sec.deviation = forcedDev;
            sec.isConform = false;
            if (btn) {
                btn.textContent = '🔧 Recalibrar & Normalizar Cota';
                btn.className = 'btn-large-success btn-compact';
            }
            playSound('alarm');
            showToast(
                `🚨 DESVIO DETECTADO NA CAM-01: +${forcedDev.toFixed(2)} mm acima do nominal (Limite ±${spec.tolDia.toFixed(2)} mm)!`,
                'danger'
            );
            addSupervisorLog(
                `🚨 ALERTA METROLÓGICO CAM-01: Peça no Posto ${sec.id} fora de tolerância (+${forcedDev.toFixed(2)} mm).`
            );
        } else {
            syncSectorNominalMeasurements(sec.id);
            if (btn) {
                btn.textContent = '⚠️ Simular Desvio Fora da Tolerância';
                btn.className = 'btn-large-danger btn-compact';
            }
            playSound('unlock');
            showToast('✅ Cota recalibrada e normalizada dentro da tolerância nominal.', 'success');
            addSupervisorLog(`✅ Câmera CAM-01 normalizada após ajuste metrológico no Posto ${sec.id}.`);
        }

        updateIHMVisualState();
        updateVisionHUD();
        updateSupervisorModule();
    }

    function initVisionModule() {
        renderSingleSimulatorLoop();
        setVisionMode('simulator');

        document.getElementById('btnModeBrowserYolo')?.addEventListener('click', () => setVisionMode('browser_yolo'));
        document.getElementById('btnModeBackendStream')?.addEventListener('click', () => setVisionMode('backend_stream'));
        document.getElementById('btnModeSimulator')?.addEventListener('click', () => setVisionMode('simulator'));

        document.getElementById('btnSimulateDefect')?.addEventListener('click', toggleDefectSimulation);

        document.getElementById('btnToggleHud')?.addEventListener('click', () => {
            state.hudOverlaysVisible = !state.hudOverlaysVisible;
            const hud = document.getElementById('hudOverlay1');
            if (hud) hud.style.display = state.hudOverlaysVisible ? 'flex' : 'none';
            playSound('beep');
        });

        const visPiece = document.getElementById('visionPieceSelect');
        if (visPiece) {
            visPiece.addEventListener('change', () => {
                state.activeVisionPieceKey = visPiece.value;
                state.sectors[state.activeSectorId].pieceType = visPiece.value;
                const ihmPiece = document.getElementById('pieceTypeSelect');
                if (ihmPiece) ihmPiece.value = visPiece.value;
                syncSectorNominalMeasurements(state.activeSectorId);
                updateIHMVisualState();
                updateVisionHUD();
                savePersistedState();
            });
        }

        // Ativar modelo YOLO selecionado
        document.getElementById('btnActivateModel')?.addEventListener('click', async () => {
            const sel = document.getElementById('visionModelSelect');
            if (!sel || !state.backendOnline) {
                showToast('Inicie o servidor Python (ABRIR_SISTEMA.bat) para trocar o modelo YOLO.', 'warning');
                return;
            }
            try {
                showToast(`Carregando modelo ${sel.value}...`, 'info');
                const res = await fetch(`${API_BASE}/api/models/activate?modelName=${encodeURIComponent(sel.value)}`, {
                    method: 'POST'
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || 'Erro ao carregar modelo');
                state.activeModelName = data.activeModel;
                playSound('unlock');
                showToast(`✅ Modelo YOLO [${data.activeModel}] ativado na Câmera CAM-01!`, 'success');
                pollBackendStatus();
            } catch (err) {
                showToast('Erro: ' + err.message, 'danger');
            }
        });

        // Calibração manual px/mm & sensibilidade
        const inputPx = document.getElementById('inputPxPerMm');
        const inputConf = document.getElementById('inputConfThres');
        if (inputPx) inputPx.value = state.pxPerMm.toFixed(2);
        if (inputConf) inputConf.value = Math.round(state.confThreshold * 100);

        document.getElementById('btnSaveCalibration')?.addEventListener('click', async () => {
            const newPx = Math.max(0.05, parseFloat(inputPx?.value || '3.50'));
            const newConf = Math.min(95, Math.max(10, parseFloat(inputConf?.value || '35'))) / 100.0;
            state.pxPerMm = newPx;
            state.confThreshold = newConf;
            updateVisionHUD();
            savePersistedState();
            if (state.backendOnline) {
                await fetch(`${API_BASE}/api/camera/calibrate`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        referenceMm: 0,
                        pxPerMmDirect: newPx,
                        confThreshold: newConf
                    })
                }).catch(() => {});
            }
            playSound('finish');
            showToast(`📏 Escala ajustada: ${newPx.toFixed(2)} px/mm | Confiança YOLO: ${Math.round(newConf * 100)}%`, 'success');
        });

        // Auto-calibrar usando peça detectada na câmera e diâmetro nominal
        document.getElementById('btnAutoCalibratePiece')?.addEventListener('click', async () => {
            const spec = state.specifications[state.activeVisionPieceKey] || Object.values(state.specifications)[0];
            if (!spec) return;

            let measuredPx = 0;
            if (state.visionMode === 'browser_yolo' && state.latestDetections.length > 0) {
                measuredPx = state.latestDetections[0].measuredPxW || 0;
            }
            if (!state.backendOnline) {
                showToast('Conecte o servidor Python + Câmera com uma peça visível para auto-calibrar.', 'warning');
                return;
            }
            try {
                const res = await fetch(`${API_BASE}/api/camera/calibrate`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        referenceMm: spec.nominalDia,
                        measuredPx: measuredPx > 0 ? measuredPx : null
                    })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || 'Falha na auto-calibração');
                state.pxPerMm = Number(data.calibration.px_per_mm);
                if (inputPx) inputPx.value = state.pxPerMm.toFixed(2);
                updateVisionHUD();
                playSound('unlock');
                showToast(
                    `🎯 Auto-calibração concluída para Ø${spec.nominalDia}mm: ${state.pxPerMm.toFixed(2)} px/mm!`,
                    'success'
                );
            } catch (err) {
                showToast(err.message, 'warning');
            }
        });
    }

    // ==========================================================================
    // 9. MÓDULO NOVO: TREINAMENTO DE NOVAS PEÇAS (DATASET + ULTRALYTICS YOLO)
    // ==========================================================================
    const annotState = {
        camActive: false,
        camMode: null, // 'browser_video' | 'opencv_mjpeg'
        camStream: null,
        loadedImage: null,
        bboxNorm: [0.50, 0.50, 0.46, 0.48],
        dragging: false,
        startX: 0,
        startY: 0,
        pollTrainTimer: null
    };

    async function stopDatasetCamera() {
        if (annotState.camStream) {
            annotState.camStream.getTracks().forEach(t => t.stop());
            annotState.camStream = null;
        }
        const video = document.getElementById('datasetCamVideo');
        if (video) video.srcObject = null;

        const mjpegImg = document.getElementById('datasetMjpegImg');
        if (mjpegImg) mjpegImg.removeAttribute('src');

        if (annotState.camMode === 'opencv_mjpeg' && state.backendOnline) {
            await fetch(`${API_BASE}/api/camera/stop`, { method: 'POST' }).catch(() => {});
        }
        annotState.camActive = false;
        annotState.camMode = null;
        const btnCam = document.getElementById('btnStartDatasetCam');
        if (btnCam) btnCam.textContent = '📷 Ligar Câmera p/ Treinamento';
    }

    async function startDatasetCamera() {
        const btnCam = document.getElementById('btnStartDatasetCam');
        const video = document.getElementById('datasetCamVideo');
        const mjpegImg = document.getElementById('datasetMjpegImg');
        const sourceVal = document.getElementById('datasetCameraSourceSelect')?.value || 'auto';

        // Libera câmera do módulo de Videomonitoramento caso estivesse ativa para não dar tela preta por conflito!
        if (state.visionMode !== 'simulator') {
            await setVisionMode('simulator');
        }
        await stopDatasetCamera();

        if (btnCam) btnCam.textContent = '⏳ Iniciando Câmera...';

        const tryStartOpenCv = async (camIdx = -1) => {
            if (!state.backendOnline) {
                throw new Error('Servidor Python offline. Execute ABRIR_SISTEMA.bat.');
            }
            const res = await fetch(`${API_BASE}/api/camera/start?cameraIndex=${camIdx}`, { method: 'POST' });
            const data = await res.json();
            if (!data.ok) throw new Error(data.message || 'Câmera OpenCV não encontrada.');
            if (mjpegImg) {
                mjpegImg.src = `${API_BASE}/api/camera/raw_stream?t=${Date.now()}`;
            }
            annotState.camActive = true;
            annotState.camMode = 'opencv_mjpeg';
            annotState.loadedImage = null;
            if (btnCam) btnCam.textContent = '⏹️ Parar Câmera';
            const badge = document.getElementById('annotStatusBadge');
            if (badge) badge.textContent = `Câmera OpenCV Ativa (Índice ${data.cameraIndex}) ✓`;
            playSound('beep');
            showToast(`📷 Câmera física conectada via Python OpenCV (Índice ${data.cameraIndex})!`, 'success');
        };

        try {
            if (sourceVal.startsWith('opencv_')) {
                const idx = sourceVal === 'opencv_auto' ? -1 : parseInt(sourceVal.split('_')[1], 10);
                await tryStartOpenCv(idx);
                return;
            }

            if (sourceVal.startsWith('web:')) {
                const devId = sourceVal.slice(4);
                const { stream } = await openSmartWebcamStream(video, devId);
                annotState.camStream = stream;
                annotState.camActive = true;
                annotState.camMode = 'browser_video';
                annotState.loadedImage = null;
                if (btnCam) btnCam.textContent = '⏹️ Parar Câmera';
                playSound('beep');
                showToast('📷 Webcam selecionada iniciada com sucesso!', 'success');
                return;
            }

            // Modo AUTO inteligente:
            // Se o servidor Python estiver online, usa OpenCV Auto-Scan se o navegador falhar ou vier com câmera virtual preta!
            try {
                const { stream, brightness } = await openSmartWebcamStream(video, null);
                if (brightness < 1.8 && state.backendOnline) {
                    stream.getTracks().forEach(t => t.stop());
                    video.srcObject = null;
                    await tryStartOpenCv(-1);
                    return;
                }
                annotState.camStream = stream;
                annotState.camActive = true;
                annotState.camMode = 'browser_video';
                annotState.loadedImage = null;
                if (btnCam) btnCam.textContent = '⏹️ Parar Câmera';
                const badge = document.getElementById('annotStatusBadge');
                if (badge) badge.textContent = 'Webcam Ativa — Desenhe a caixa na peça';
                playSound('beep');
                showToast('📷 Câmera ativa para captura de novas peças!', 'success');
            } catch (webErr) {
                if (state.backendOnline) {
                    await tryStartOpenCv(-1);
                } else {
                    throw webErr;
                }
            }
        } catch (err) {
            await stopDatasetCamera();
            showToast('Não foi possível abrir a câmera: ' + err.message, 'danger');
        }
    }

    function renderRegisteredPiecesList() {
        const listEl = document.getElementById('registeredPiecesList');
        const countBadge = document.getElementById('registeredPiecesCount');
        const entries = Object.entries(state.specifications);
        if (countBadge) countBadge.textContent = `${entries.length} Peças`;
        if (!listEl) return;

        listEl.innerHTML = '';
        entries.forEach(([key, spec]) => {
            const count = state.datasetCounts[key] || 0;
            const row = document.createElement('div');
            row.className = 'piece-chip-row';
            row.innerHTML = `
                <div class="piece-chip-meta">
                    <strong>${spec.shortName || spec.name} <code style="color:var(--cyan-accent);">[${key}]</code></strong>
                    <small>Nominal: Ø ${Number(spec.nominalDia).toFixed(2)} mm (±${Number(spec.tolDia).toFixed(2)}) | Comp: ${Number(spec.nominalLen).toFixed(1)} mm</small>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                    <span class="nav-badge ${count > 0 ? 'pulse' : ''}">${count} fotos</span>
                </div>
            `;
            listEl.appendChild(row);
        });
    }

    function renderAnnotationStageLoop() {
        const canvas = document.getElementById('annotationCanvas');
        const video = document.getElementById('datasetCamVideo');
        const mjpegImg = document.getElementById('datasetMjpegImg');
        if (canvas) {
            const ctx = canvas.getContext('2d');
            const w = canvas.width;
            const h = canvas.height;

            ctx.fillStyle = '#060a12';
            ctx.fillRect(0, 0, w, h);

            if (annotState.camActive && annotState.camMode === 'browser_video' && video && video.readyState >= 2 && video.videoWidth > 0) {
                ctx.drawImage(video, 0, 0, w, h);
            } else if (annotState.camActive && annotState.camMode === 'opencv_mjpeg' && mjpegImg && mjpegImg.complete && mjpegImg.naturalWidth > 0) {
                ctx.drawImage(mjpegImg, 0, 0, w, h);
            } else if (annotState.loadedImage) {
                ctx.drawImage(annotState.loadedImage, 0, 0, w, h);
            } else {
                // Fundo guia instrutivo
                ctx.strokeStyle = 'rgba(0, 210, 255, 0.1)';
                for (let x = 0; x < w; x += 32) {
                    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
                }
                for (let y = 0; y < h; y += 32) {
                    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
                }
                ctx.fillStyle = '#94a3b8';
                ctx.font = '15px "Inter", sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(
                    annotState.camActive
                        ? 'Aguardando sinal de vídeo da câmera...'
                        : 'Clique em "📷 Ligar Câmera p/ Treinamento" ou "📂 Enviar Fotos do PC"',
                    w / 2,
                    h / 2 - 8
                );
                ctx.fillStyle = '#00d2ff';
                ctx.font = '12px "JetBrains Mono", monospace';
                ctx.fillText('Arraste o mouse aqui para desenhar a Bounding Box YOLO', w / 2, h / 2 + 18);
                ctx.textAlign = 'start';
            }

            // Desenha a Bounding Box YOLO atual [xc, yc, bw, bh]
            const [xc, yc, bw, bh] = annotState.bboxNorm;
            const rx = (xc - bw / 2) * w;
            const ry = (yc - bh / 2) * h;
            const rw = bw * w;
            const rh = bh * h;

            ctx.strokeStyle = '#00e676';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(rx, ry, rw, rh);
            ctx.fillStyle = 'rgba(0, 230, 118, 0.10)';
            ctx.fillRect(rx, ry, rw, rh);

            const selectedClass = document.getElementById('datasetClassSelect')?.value || 'peca';
            ctx.fillStyle = 'rgba(10, 14, 22, 0.9)';
            ctx.fillRect(rx, Math.max(0, ry - 24), 250, 22);
            ctx.fillStyle = '#00e676';
            ctx.font = 'bold 12px "JetBrains Mono", monospace';
            ctx.fillText(
                `CLASSE: ${selectedClass.toUpperCase()} (${Math.round(rw)}x${Math.round(rh)}px)`,
                rx + 6,
                Math.max(15, ry - 8)
            );
        }
        requestAnimationFrame(renderAnnotationStageLoop);
    }

    function getCleanAnnotationFrameBase64() {
        const video = document.getElementById('datasetCamVideo');
        const mjpegImg = document.getElementById('datasetMjpegImg');
        const temp = document.createElement('canvas');
        temp.width = 640;
        temp.height = 480;
        const tctx = temp.getContext('2d');

        if (annotState.camActive && annotState.camMode === 'browser_video' && video && video.readyState >= 2 && video.videoWidth > 0) {
            tctx.drawImage(video, 0, 0, temp.width, temp.height);
            return temp.toDataURL('image/jpeg', 0.92);
        }
        if (annotState.camActive && annotState.camMode === 'opencv_mjpeg' && mjpegImg && mjpegImg.complete && mjpegImg.naturalWidth > 0) {
            try {
                tctx.drawImage(mjpegImg, 0, 0, temp.width, temp.height);
                return temp.toDataURL('image/jpeg', 0.92);
            } catch (_) {
                return 'USE_BACKEND_CAMERA';
            }
        }
        if (annotState.loadedImage) {
            tctx.drawImage(annotState.loadedImage, 0, 0, temp.width, temp.height);
            return temp.toDataURL('image/jpeg', 0.92);
        }
        return null;
    }

    async function refreshDatasetSummary() {
        if (!state.backendOnline) return;
        try {
            const res = await fetch(`${API_BASE}/api/dataset/summary`);
            if (!res.ok) return;
            const data = await res.json();
            state.datasetCounts = data.countsByClass || {};
            state.datasetSamples = data.samples || [];

            const badge = document.getElementById('datasetCountBadge');
            if (badge) badge.textContent = `${data.totalSamples || 0} amostras`;

            renderRegisteredPiecesList();
            renderSamplesGallery();
        } catch (_) {}
    }

    function renderSamplesGallery() {
        const gallery = document.getElementById('samplesGallery');
        if (!gallery) return;

        if (!state.datasetSamples || state.datasetSamples.length === 0) {
            gallery.innerHTML = '<p style="color: var(--text-muted); font-size: 0.85rem; grid-column: 1 / -1;">Nenhuma amostra salva ainda. Ligue a câmera ou envie fotos da peça acima.</p>';
            return;
        }

        gallery.innerHTML = '';
        state.datasetSamples.forEach(s => {
            const card = document.createElement('div');
            card.className = 'sample-thumb-card';
            card.innerHTML = `
                <img src="${API_BASE}${s.url}" alt="${s.classKey}" loading="lazy">
                <div class="sample-thumb-footer">
                    <span style="color:var(--cyan-accent);">${s.classKey}</span>
                    <button class="sample-del-btn" data-id="${s.id}" title="Excluir amostra">🗑️</button>
                </div>
            `;
            card.querySelector('.sample-del-btn')?.addEventListener('click', async () => {
                if (!state.backendOnline) return;
                await fetch(`${API_BASE}/api/dataset/sample/${encodeURIComponent(s.id)}`, { method: 'DELETE' });
                playSound('beep');
                refreshDatasetSummary();
            });
            gallery.appendChild(card);
        });
    }

    async function captureSingleSample() {
        if (!state.backendOnline) {
            showToast('Inicie o sistema pelo ABRIR_SISTEMA.bat para salvar imagens no Dataset YOLO.', 'warning');
            return false;
        }
        const classKey = document.getElementById('datasetClassSelect')?.value;
        const imgB64 = getCleanAnnotationFrameBase64();
        if (!imgB64) {
            showToast('Ligue a câmera ou carregue uma foto da peça antes de salvar a amostra!', 'warning');
            playSound('alarm');
            return false;
        }

        try {
            const payload = imgB64 === 'USE_BACKEND_CAMERA'
                ? { classKey, useBackendCamera: true, bboxNorm: annotState.bboxNorm }
                : { classKey, imageBase64: imgB64, bboxNorm: annotState.bboxNorm };

            const res = await fetch(`${API_BASE}/api/dataset/sample`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Falha ao salvar amostra');
            playSound('beep');
            await refreshDatasetSummary();
            return true;
        } catch (err) {
            showToast('Erro ao salvar amostra: ' + err.message, 'danger');
            return false;
        }
    }

    function startTrainingStatusPolling() {
        if (annotState.pollTrainTimer) clearInterval(annotState.pollTrainTimer);
        annotState.pollTrainTimer = setInterval(async () => {
            if (!state.backendOnline) return;
            try {
                const res = await fetch(`${API_BASE}/api/training/status`);
                if (!res.ok) return;
                const st = await res.json();

                const badge = document.getElementById('trainEngineBadge');
                const txt = document.getElementById('trainStatusText');
                const pct = document.getElementById('trainProgressPct');
                const bar = document.getElementById('trainProgressBar');
                const epEl = document.getElementById('trainMetricEpoch');
                const boxEl = document.getElementById('trainMetricBoxLoss');
                const clsEl = document.getElementById('trainMetricClsLoss');
                const mapEl = document.getElementById('trainMetricMap50');
                const logEl = document.getElementById('trainingConsoleLog');
                const btnStart = document.getElementById('btnStartYoloTraining');

                if (txt) txt.textContent = st.statusText || '';
                if (pct) pct.textContent = `${st.progressPct || 0}%`;
                if (bar) bar.style.width = `${st.progressPct || 0}%`;
                if (epEl) epEl.textContent = `${st.currentEpoch || 0} / ${st.totalEpochs || 0}`;
                if (boxEl && st.metrics?.box_loss !== undefined) boxEl.textContent = st.metrics.box_loss;
                if (clsEl && st.metrics?.cls_loss !== undefined) clsEl.textContent = st.metrics.cls_loss;
                if (mapEl && st.metrics?.mAP50 !== undefined) mapEl.textContent = `${(st.metrics.mAP50 * 100).toFixed(1)}%`;
                if (logEl && Array.isArray(st.logs) && st.logs.length > 0) {
                    logEl.textContent = st.logs.join('\n');
                    logEl.scrollTop = logEl.scrollHeight;
                }

                if (st.isTraining) {
                    if (badge) {
                        badge.textContent = 'TREINANDO IA...';
                        badge.className = 'badge-lock';
                    }
                    if (btnStart) btnStart.disabled = true;
                } else {
                    if (btnStart) btnStart.disabled = false;
                    if (st.error) {
                        if (badge) {
                            badge.textContent = 'ERRO';
                            badge.className = 'badge-lock';
                        }
                        clearInterval(annotState.pollTrainTimer);
                        annotState.pollTrainTimer = null;
                    } else if (st.progressPct === 100) {
                        if (badge) {
                            badge.textContent = 'CONCLUÍDO & ATIVO';
                            badge.className = 'badge-lock unlocked';
                        }
                        playSound('finish');
                        showToast('🎉 Treinamento YOLO concluído! Novo modelo ativado na Câmera CAM-01!', 'success');
                        pollBackendStatus();
                        clearInterval(annotState.pollTrainTimer);
                        annotState.pollTrainTimer = null;
                    }
                }
            } catch (_) {}
        }, 1000);
    }

    function initPieceTrainingModule() {
        renderAnnotationStageLoop();

        // 1. Cadastrar Nova Peça Metálica
        const newPieceForm = document.getElementById('newPieceForm');
        if (newPieceForm) {
            newPieceForm.addEventListener('submit', async () => {
                const shortName = document.getElementById('newPieceShortName').value.trim();
                const ref = document.getElementById('newPieceRef').value.trim();
                const nominalDia = parseFloat(document.getElementById('newPieceDia').value);
                const tolDia = parseFloat(document.getElementById('newPieceTolDia').value);
                const nominalLen = parseFloat(document.getElementById('newPieceLen').value);
                const tolLen = parseFloat(document.getElementById('newPieceTolLen').value);

                if (!shortName || isNaN(nominalDia)) return;
                const key = slugifyPiece(shortName);
                const fullName = `${shortName} Ø${nominalDia}mm (Ref: ${ref || 'CUSTOM'})`;

                const pieceObj = {
                    key,
                    name: fullName,
                    shortName,
                    ref: ref || 'CUSTOM',
                    nominalDia,
                    tolDia: isNaN(tolDia) ? 0.15 : tolDia,
                    nominalLen: isNaN(nominalLen) ? 100.0 : nominalLen,
                    tolLen: isNaN(tolLen) ? 0.50 : tolLen
                };

                state.specifications[key] = pieceObj;
                populatePieceSelects();

                // Já seleciona a nova peça para captura imediata!
                const dsSel = document.getElementById('datasetClassSelect');
                if (dsSel) dsSel.value = key;

                savePersistedState();
                if (state.backendOnline) {
                    await fetch(`${API_BASE}/api/pieces`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(pieceObj)
                    }).catch(() => {});
                }

                newPieceForm.reset();
                playSound('unlock');
                showToast(`➕ Peça "${shortName}" [${key}] cadastrada em todo o sistema! Agora capture amostras ao lado.`, 'success');
                addSupervisorLog(`🧠 Nova peça metálica cadastrada para visão YOLO: ${fullName}.`);
            });
        }

        // 2. Desenho de Bounding Box com o Mouse no Canvas de Anotação
        const canvas = document.getElementById('annotationCanvas');
        if (canvas) {
            const getCanvasCoords = (evt) => {
                const rect = canvas.getBoundingClientRect();
                const scaleX = canvas.width / rect.width;
                const scaleY = canvas.height / rect.height;
                const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
                const clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
                return {
                    x: Math.max(0, Math.min(canvas.width, (clientX - rect.left) * scaleX)),
                    y: Math.max(0, Math.min(canvas.height, (clientY - rect.top) * scaleY))
                };
            };

            canvas.addEventListener('mousedown', (e) => {
                const pt = getCanvasCoords(e);
                annotState.dragging = true;
                annotState.startX = pt.x;
                annotState.startY = pt.y;
            });

            window.addEventListener('mousemove', (e) => {
                if (!annotState.dragging) return;
                const pt = getCanvasCoords(e);
                const x1 = Math.min(annotState.startX, pt.x);
                const y1 = Math.min(annotState.startY, pt.y);
                const x2 = Math.max(annotState.startX, pt.x);
                const y2 = Math.max(annotState.startY, pt.y);
                if (x2 - x1 > 12 && y2 - y1 > 12) {
                    annotState.bboxNorm = [
                        ((x1 + x2) / 2) / canvas.width,
                        ((y1 + y2) / 2) / canvas.height,
                        (x2 - x1) / canvas.width,
                        (y2 - y1) / canvas.height
                    ];
                }
            });

            window.addEventListener('mouseup', () => {
                if (annotState.dragging) {
                    annotState.dragging = false;
                    const badge = document.getElementById('annotStatusBadge');
                    if (badge) badge.textContent = 'Caixa ajustada manualmente ✓';
                }
            });
        }

        // Ligar / Desligar câmera na aba de Treinamento + troca dinâmica de dispositivo
        const btnCam = document.getElementById('btnStartDatasetCam');
        const camSourceSel = document.getElementById('datasetCameraSourceSelect');
        refreshCameraDeviceDropdown();

        if (btnCam) {
            btnCam.addEventListener('click', async () => {
                if (!annotState.camActive) {
                    await startDatasetCamera();
                } else {
                    await stopDatasetCamera();
                }
            });
        }

        if (camSourceSel) {
            camSourceSel.addEventListener('change', async () => {
                if (annotState.camActive) {
                    await startDatasetCamera();
                }
            });
        }

        // Upload de fotos do computador (1 foto carrega no palco p/ ajuste; múltiplas fotos salvam em lote!)
        const fileInput = document.getElementById('datasetFileInput');
        if (fileInput) {
            fileInput.addEventListener('change', async () => {
                const files = Array.from(fileInput.files || []);
                if (files.length === 0) return;

                if (annotState.camActive) await stopDatasetCamera();

                if (files.length === 1) {
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                        const img = new Image();
                        img.onload = async () => {
                            annotState.loadedImage = img;
                            showToast('Foto carregada! Ajuste a caixa verde ou clique em Salvar Amostra.', 'info');
                            if (state.backendOnline) {
                                const res = await fetch(`${API_BASE}/api/dataset/auto-bbox`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ imageBase64: ev.target.result })
                                }).catch(() => null);
                                if (res && res.ok) {
                                    const d = await res.json();
                                    if (d.bboxNorm) annotState.bboxNorm = d.bboxNorm;
                                }
                            }
                        };
                        img.src = ev.target.result;
                    };
                    reader.readAsDataURL(files[0]);
                } else {
                    if (!state.backendOnline) {
                        showToast('Inicie o servidor Python pelo ABRIR_SISTEMA.bat para importar múltiplas fotos.', 'warning');
                        return;
                    }
                    const classKey = document.getElementById('datasetClassSelect')?.value;
                    let saved = 0;
                    for (const f of files) {
                        const b64 = await new Promise(resolve => {
                            const r = new FileReader();
                            r.onload = e => resolve(e.target.result);
                            r.readAsDataURL(f);
                        });
                        const res = await fetch(`${API_BASE}/api/dataset/sample`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ classKey, imageBase64: b64 })
                        }).catch(() => null);
                        if (res && res.ok) saved++;
                    }
                    playSound('finish');
                    showToast(`📸 ${saved} fotos importadas e auto-anotadas para [${classKey}]!`, 'success');
                    refreshDatasetSummary();
                }
                fileInput.value = '';
            });
        }

        // Auto-detectar contorno (Bounding Box assistida)
        document.getElementById('btnAutoBbox')?.addEventListener('click', async () => {
            if (!state.backendOnline) {
                showToast('Inicie o servidor Python ativo para auto-detectar.', 'warning');
                return;
            }
            const b64 = getCleanAnnotationFrameBase64();
            if (!b64) {
                showToast('Ligue a câmera ou carregue uma foto primeiro.', 'warning');
                return;
            }
            if (b64 === 'USE_BACKEND_CAMERA') {
                const snapRes = await fetch(`${API_BASE}/api/camera/snapshot`);
                if (snapRes.ok) {
                    const snap = await snapRes.json();
                    if (snap.suggestedBbox) annotState.bboxNorm = snap.suggestedBbox;
                    playSound('beep');
                    showToast('🎯 Contorno da peça detectado automaticamente!', 'info');
                }
                return;
            }
            const res = await fetch(`${API_BASE}/api/dataset/auto-bbox`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ imageBase64: b64 })
            });
            if (res.ok) {
                const d = await res.json();
                if (d.bboxNorm) annotState.bboxNorm = d.bboxNorm;
                playSound('beep');
                showToast('🎯 Contorno da peça detectado automaticamente!', 'info');
            }
        });

        // Capturar 1 amostra
        document.getElementById('btnCaptureSample')?.addEventListener('click', async () => {
            const ok = await captureSingleSample();
            if (ok) showToast('📸 Amostra rotulada salva no Dataset YOLO!', 'success');
        });

        // Captura em Rajada (5 fotos girando a peça)
        document.getElementById('btnBurstCapture')?.addEventListener('click', async () => {
            if (!getCleanAnnotationFrameBase64()) {
                showToast('Ligue a câmera antes de iniciar a captura em rajada!', 'warning');
                return;
            }
            showToast('⚡ Iniciando rajada de 5 capturas — gire levemente a peça...', 'info');
            let count = 0;
            for (let i = 0; i < 5; i++) {
                const ok = await captureSingleSample();
                if (ok) count++;
                await new Promise(r => setTimeout(r, 650));
            }
            if (count > 0) {
                playSound('finish');
                showToast(`✅ Rajada concluída: ${count} novas amostras adicionadas ao Dataset!`, 'success');
            }
        });

        document.getElementById('btnRefreshDataset')?.addEventListener('click', refreshDatasetSummary);

        // 3. Iniciar Treinamento Real Ultralytics YOLO
        document.getElementById('btnStartYoloTraining')?.addEventListener('click', async () => {
            if (!state.backendOnline) {
                showToast('Servidor Python offline! Execute ABRIR_SISTEMA.bat para treinar modelos YOLO.', 'danger');
                return;
            }
            const baseModel = document.getElementById('trainBaseModel')?.value || 'yolo26n.pt';
            const epochs = parseInt(document.getElementById('trainEpochs')?.value || '12', 10);
            const imgsz = parseInt(document.getElementById('trainImgsz')?.value || '320', 10);
            const batch = parseInt(document.getElementById('trainBatch')?.value || '4', 10);

            try {
                const res = await fetch(`${API_BASE}/api/training/start`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ baseModel, epochs, imgsz, batch })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.detail || 'Não foi possível iniciar o treino');

                playSound('unlock');
                showToast(`🚀 Treinamento Ultralytics YOLO iniciado (${epochs} épocas)! Acompanhe abaixo.`, 'success');
                addSupervisorLog(`🧠 Treinamento YOLO iniciado para novas peças (${data.dataset?.totalSamples || 0} amostras).`);
                startTrainingStatusPolling();
            } catch (err) {
                playSound('alarm');
                showToast(err.message, 'danger');
            }
        });
    }

    // ==========================================================================
    // 10. MÓDULO 3: SUPERVISÃO & KPIS REAIS DINÂMICOS
    // ==========================================================================
    function addSupervisorLog(message) {
        const logBox = document.getElementById('supervisorEventsLog');
        if (!logBox) return;
        const entry = document.createElement('div');
        entry.className = message.includes('🚨') || message.includes('⚠️') ? 'event-entry alert' : 'event-entry';
        entry.innerHTML = `
            <span class="event-time">[${getTimestamp()}]</span>
            <span class="event-desc">${message}</span>
        `;
        logBox.prepend(entry);
    }

    function updateKPIs() {
        const logs = state.traceabilityLogs || [];
        const total = logs.length;
        const conformCount = logs.filter(l => l.status !== 'NÃO CONFORME').length;
        const rate = total > 0 ? ((conformCount / total) * 100).toFixed(1) : '100.0';

        // Tempo médio de ciclo real
        let totalSec = 0;
        let counted = 0;
        logs.forEach(l => {
            if (typeof l.cycleSec === 'number' && l.cycleSec > 0) {
                totalSec += l.cycleSec;
                counted++;
            } else if (l.cycle) {
                const nums = l.cycle.match(/\d+/g);
                if (nums && nums.length >= 2) {
                    totalSec += parseInt(nums[0], 10) * 60 + parseInt(nums[1], 10);
                    counted++;
                }
            }
        });
        const avgSec = counted > 0 ? Math.round(totalSec / counted) : 0;

        const elCount = document.getElementById('kpiPiecesCount');
        const elSub = document.getElementById('kpiPiecesSub');
        const elRate = document.getElementById('kpiConformRate');
        const elCycle = document.getElementById('kpiAvgCycle');
        const elBlocks = document.getElementById('kpiPokaYokeCount');
        const elBlocksSub = document.getElementById('kpiPokaYokeSub');

        const uniqueSerials = new Set(logs.map(l => l.serial)).size;
        if (elCount) elCount.textContent = `${total} etapas`;
        if (elSub) elSub.textContent = `${uniqueSerials} peça(s) única(s) no histórico`;
        if (elRate) {
            elRate.textContent = `${rate}%`;
            elRate.style.color = parseFloat(rate) >= 95 ? 'var(--green-conform)' : 'var(--amber-warning)';
        }
        if (elCycle) elCycle.textContent = formatSeconds(avgSec);
        if (elBlocks) {
            elBlocks.textContent = `${state.pokaYokeBlocks} bloqueio${state.pokaYokeBlocks === 1 ? '' : 's'}`;
            elBlocks.style.color = state.pokaYokeBlocks > 0 ? 'var(--amber-warning)' : '#ffffff';
        }
        if (elBlocksSub) {
            elBlocksSub.textContent = state.pokaYokeBlocks > 0
                ? 'Tentativas barradas com segurança'
                : '100% tentativas válidas';
        }
    }

    function updateSupervisorProgress(sectorId, elapsedSec) {
        const fill = document.getElementById(`stationProgressFill${sectorId}`);
        const pctEl = document.getElementById(`stationProgressPct${sectorId}`);
        if (fill && pctEl) {
            const pct = Math.min(100, Math.round((elapsedSec / 65) * 100));
            fill.style.width = `${pct}%`;
            pctEl.textContent = `${pct}%`;
        }
    }

    function updateSupervisorModule() {
        for (let i = 1; i <= 3; i++) {
            const sec = state.sectors[i];
            const spec = state.specifications[sec.pieceType] || Object.values(state.specifications)[0];
            const cardEl = document.getElementById(`stationCard${i}`);
            const nameEl = document.getElementById(`stationOpName${i}`);
            const matEl = document.getElementById(`stationOpMat${i}`);
            const pieceEl = document.getElementById(`stationPiece${i}`);
            const serialEl = document.getElementById(`stationSerial${i}`);
            const startEl = document.getElementById(`stationStart${i}`);
            const badgeEl = document.getElementById(`stationBadge${i}`);
            const avatarEl = document.getElementById(`stationAvatar${i}`);
            const camTagEl = document.getElementById(`stationCamTag${i}`);
            const stTextEl = document.getElementById(`stationStatusText${i}`);

            if (cardEl) cardEl.classList.toggle('in-progress', sec.status === 'EM OPERAÇÃO');
            if (nameEl) nameEl.textContent = sec.operator ? sec.operator.nome : 'Nenhum operador logado';
            if (matEl) matEl.textContent = sec.operator ? `Matrícula: ${sec.operator.matricula}` : 'Credenciamento pendente';
            if (pieceEl && spec) pieceEl.textContent = `${spec.shortName || spec.name} Ø${spec.nominalDia}mm`;
            if (serialEl) serialEl.textContent = `${sec.serial} / ${sec.lote}`;
            if (startEl) startEl.textContent = sec.startTime || '--:--:--';

            if (badgeEl) {
                badgeEl.textContent = sec.status;
                badgeEl.className = (sec.status === 'EM OPERAÇÃO' || sec.unlocked)
                    ? 'badge-lock unlocked'
                    : 'badge-lock';
            }
            if (avatarEl) {
                if (sec.operator) {
                    const parts = sec.operator.nome.split(' ');
                    avatarEl.textContent = parts[0][0] + (parts[1] ? parts[1][0] : '');
                } else {
                    avatarEl.textContent = '--';
                }
            }
            if (camTagEl) {
                camTagEl.textContent = `CAM-01: Ø ${sec.measuredDia.toFixed(2)}mm (${sec.isConform ? 'Conforme' : 'ALERTA'})`;
                camTagEl.style.color = sec.isConform ? 'var(--cyan-accent)' : 'var(--red-alert)';
            }
            if (stTextEl) {
                stTextEl.textContent = sec.unlocked ? 'Posto Liberado' : 'Poka-Yoke Travado';
            }
        }
        updateKPIs();
    }

    // ==========================================================================
    // 11. MÓDULO 4: PORTAL DE GESTÃO (SALVAMENTO REAL DE TOLERÂNCIAS & OPERADORES)
    // ==========================================================================
    function renderManagementSpecsTable() {
        const tbody = document.getElementById('mgmtSpecsTableBody');
        if (!tbody) return;
        tbody.innerHTML = '';

        Object.entries(state.specifications).forEach(([key, spec]) => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>${spec.shortName || spec.name}</strong> <code style="color:var(--text-muted);">[${key}]</code></td>
                <td><input type="number" step="0.01" class="table-input" value="${Number(spec.nominalDia).toFixed(2)}" data-field="nominalDia"> mm</td>
                <td><input type="number" step="0.01" class="table-input" value="${Number(spec.tolDia).toFixed(2)}" data-field="tolDia"> mm</td>
                <td><input type="number" step="0.1" class="table-input" value="${Number(spec.nominalLen).toFixed(1)}" data-field="nominalLen"> mm</td>
                <td><input type="number" step="0.05" class="table-input" value="${Number(spec.tolLen).toFixed(2)}" data-field="tolLen"> mm</td>
                <td><button class="btn-secondary btn-save-spec" style="padding:6px 12px;">💾 Salvar</button></td>
            `;

            tr.querySelector('.btn-save-spec')?.addEventListener('click', () => {
                const nominalDia = parseFloat(tr.querySelector('[data-field="nominalDia"]').value);
                const tolDia = parseFloat(tr.querySelector('[data-field="tolDia"]').value);
                const nominalLen = parseFloat(tr.querySelector('[data-field="nominalLen"]').value);
                const tolLen = parseFloat(tr.querySelector('[data-field="tolLen"]').value);

                if (isNaN(nominalDia) || isNaN(tolDia) || nominalDia <= 0 || tolDia <= 0) {
                    showToast('Informe valores numéricos válidos maiores que zero!', 'danger');
                    return;
                }

                spec.nominalDia = nominalDia;
                spec.tolDia = tolDia;
                spec.nominalLen = nominalLen;
                spec.tolLen = tolLen;
                spec.name = `${spec.shortName || key} Ø${nominalDia}mm (Ref: ${spec.ref || 'REV'})`;

                [1, 2, 3].forEach(id => {
                    if (state.sectors[id].pieceType === key) syncSectorNominalMeasurements(id);
                });

                populatePieceSelects();
                updateIHMVisualState();
                updateVisionHUD();
                updateSupervisorModule();
                savePersistedState();

                playSound('finish');
                showToast(`✅ Parâmetros metrológicos de [${spec.shortName || key}] salvos e aplicados!`, 'success');
                addSupervisorLog(`⚙️ Gestão atualizou tolerâncias de ${spec.shortName || key}: Ø${nominalDia}mm (±${tolDia}mm).`);
            });

            tbody.appendChild(tr);
        });
    }

    function renderManagementOperatorsTable() {
        const tbody = document.getElementById('mgmtOperatorsTableBody');
        if (!tbody) return;
        tbody.innerHTML = '';

        state.operators.forEach(op => {
            const tr = document.createElement('tr');
            const sectorsLabel = (op.allowedSectors || [1, 2, 3]).map(s => `Setor ${s}`).join(', ');
            const isActive = op.active !== false;

            tr.innerHTML = `
                <td><code>${op.matricula}</code></td>
                <td><strong>${op.nome}</strong></td>
                <td>${op.cargo}</td>
                <td>${sectorsLabel}</td>
                <td>
                    <span class="${isActive ? 'highlight-green' : ''}" style="${isActive ? '' : 'color:var(--red-alert); font-family:var(--font-mono);'}">
                        ● ${isActive ? 'HABILITADO(A)' : 'BLOQUEADO(A)'}
                    </span>
                </td>
                <td>
                    <button class="btn-secondary btn-toggle-op" style="padding:5px 10px;">
                        ${isActive ? '🚫 Bloquear' : '✅ Habilitar'}
                    </button>
                </td>
            `;

            tr.querySelector('.btn-toggle-op')?.addEventListener('click', () => {
                op.active = !isActive;
                populateOperatorSelects();
                savePersistedState();
                playSound('beep');
                showToast(
                    `${op.nome} agora está ${op.active ? 'HABILITADO(A)' : 'BLOQUEADO(A)'} no Poka-Yoke.`,
                    op.active ? 'success' : 'warning'
                );
                addSupervisorLog(`🔒 Gestão alterou credencial Poka-Yoke de ${op.nome} (${op.matricula}): ${op.active ? 'HABILITADO' : 'BLOQUEADO'}.`);
            });

            tbody.appendChild(tr);
        });
    }

    function initManagementModule() {
        const authForm = document.getElementById('mgmtAuthForm');
        const btnLogout = document.getElementById('btnMgmtLogout');
        const btnReset = document.getElementById('btnResetDemoData');
        const pwdInput = document.getElementById('mgmtPassword');
        const lockScreen = document.getElementById('mgmtLockScreen');
        const authPanel = document.getElementById('mgmtAuthenticatedPanel');

        if (authForm && pwdInput) {
            authForm.addEventListener('submit', () => {
                const pass = pwdInput.value.trim().toLowerCase();
                if (['admin123', 'rastremeytal', 'rastremetal', 'tsea2026'].includes(pass)) {
                    state.mgmtAuthenticated = true;
                    lockScreen.style.display = 'none';
                    authPanel.classList.add('active');
                    playSound('unlock');
                    showToast('🔓 Sessão administrativa autenticada.', 'success');
                    addSupervisorLog('🔒 Portal de Gestão acessado pela Engenharia de Processo.');
                } else {
                    playSound('alarm');
                    showToast('Senha incorreta! (Senha padrão: admin123)', 'danger');
                }
            });
        }

        if (btnLogout) {
            btnLogout.addEventListener('click', () => {
                state.mgmtAuthenticated = false;
                lockScreen.style.display = 'block';
                authPanel.classList.remove('active');
                if (pwdInput) pwdInput.value = '';
                playSound('beep');
            });
        }

        if (btnReset) {
            btnReset.addEventListener('click', () => {
                if (!confirm('Deseja restaurar as especificações, operadores e histórico para o padrão inicial?')) return;
                localStorage.removeItem(STORAGE_KEY);
                state.specifications = getDefaultSpecifications();
                state.operators = getDefaultOperators();
                state.traceabilityLogs = getDefaultLogs();
                state.pokaYokeBlocks = 0;
                savePersistedState();
                refreshAllUI();
                playSound('finish');
                showToast('🔄 Dados restaurados para o padrão de fábrica!', 'info');
            });
        }

        const addOpForm = document.getElementById('addOperatorForm');
        if (addOpForm) {
            addOpForm.addEventListener('submit', () => {
                const mat = document.getElementById('newOpMat').value.trim().toUpperCase();
                const nome = document.getElementById('newOpName').value.trim();
                const cargo = document.getElementById('newOpRole').value.trim();
                const chks = Array.from(document.querySelectorAll('.newOpSectorChk:checked')).map(c => parseInt(c.value, 10));

                if (!mat || !nome) return;
                if (chks.length === 0) {
                    showToast('Marque pelo menos 1 setor habilitado (S1, S2 ou S3)!', 'warning');
                    return;
                }
                if (state.operators.some(o => o.matricula === mat)) {
                    showToast(`Já existe operador com matrícula ${mat}!`, 'danger');
                    return;
                }

                state.operators.push({
                    matricula: mat,
                    nome,
                    cargo: cargo || 'Operador Industrial',
                    allowedSectors: chks,
                    active: true
                });
                populateOperatorSelects();
                savePersistedState();
                addOpForm.reset();
                playSound('unlock');
                showToast(`➕ Colaborador ${nome} (${mat}) credenciado com sucesso!`, 'success');
            });
        }
    }

    // ==========================================================================
    // 12. MÓDULO 5: TREINAMENTO DOS COLABORADORES (QUIZ 4 QUESTÕES + CERTIFICADO)
    // ==========================================================================
    const quizQuestions = [
        {
            q: '1) Por que a máquina permanece bloqueada no início do turno antes do registro na IHM?',
            options: [
                { text: 'A) Porque o mecanismo Poka-Yoke exige credencial válida no setor, peça e serial antes de liberar a operação.', correct: true },
                { text: 'B) Porque a câmera precisa aquecer por 30 minutos.', correct: false },
                { text: 'C) Apenas para economizar energia elétrica.', correct: false }
            ]
        },
        {
            q: '2) Qual é a função da Câmera Inteligente CAM-01 integrada ao modelo YOLO?',
            options: [
                { text: 'A) Apenas gravar vídeos decorativos sem medições.', correct: false },
                { text: 'B) Detectar a peça metálica em tempo real e aferir cotas em mm, cm e diâmetro (Ø) comparando às tolerâncias.', correct: true },
                { text: 'C) Substituir o operador na soldagem manual.', correct: false }
            ]
        },
        {
            q: '3) O que acontece ao clicar em "Finalizar Processo & Entregar ao Próximo Setor"?',
            options: [
                { text: 'A) Os dados do turno são apagados.', correct: false },
                { text: 'B) Registra horário inicial, horário final, tempo de ciclo e transfere o serial rastreado ao posto seguinte.', correct: true },
                { text: 'C) Desliga todas as telas da supervisão.', correct: false }
            ]
        },
        {
            q: '4) Caso a câmera CAM-01 aponte um desvio dimensional fora da tolerância nominal, qual é o protocolo correto?',
            options: [
                { text: 'A) Enviar a peça defeituosa diretamente para expedição sem registro.', correct: false },
                { text: 'B) Ignorar o alarme sonoro e alterar a tolerância sem autorização.', correct: false },
                { text: 'C) Reter a peça como Não Conforme para inspeção/retrabalho e acionar a supervisão/gestão.', correct: true }
            ]
        }
    ];

    let currentQuizIdx = 0;

    function renderQuizQuestion() {
        const item = quizQuestions[currentQuizIdx];
        const badge = document.getElementById('quizProgressBadge');
        const qText = document.getElementById('quizQuestionText');
        const container = document.getElementById('quizOptionsContainer');
        const feedback = document.getElementById('quizFeedback');
        const btnNext = document.getElementById('btnNextQuestion');

        if (badge) badge.textContent = `Questão ${currentQuizIdx + 1} de ${quizQuestions.length}`;
        if (qText) qText.innerHTML = `<strong>${item.q}</strong>`;
        if (feedback) feedback.textContent = '';
        if (btnNext) btnNext.style.display = 'none';
        if (!container) return;

        container.innerHTML = '';
        item.options.forEach(opt => {
            const btn = document.createElement('button');
            btn.className = 'quiz-option-btn';
            btn.textContent = opt.text;
            btn.addEventListener('click', () => {
                container.querySelectorAll('.quiz-option-btn').forEach(b => b.classList.remove('correct', 'wrong'));
                if (opt.correct) {
                    btn.classList.add('correct');
                    playSound('unlock');
                    if (currentQuizIdx < quizQuestions.length - 1) {
                        feedback.textContent = '✅ Correto! Avance para a próxima questão.';
                        feedback.style.color = 'var(--green-conform)';
                        if (btnNext) btnNext.style.display = 'inline-block';
                    } else {
                        feedback.textContent = '🎉 Parabéns! Avaliação 100% concluída! Etapa 4 homologada e Certificado liberado.';
                        feedback.style.color = 'var(--green-conform)';
                        document.getElementById('trainingStep4')?.classList.add('completed');
                    }
                } else {
                    btn.classList.add('wrong');
                    playSound('alarm');
                    feedback.textContent = '❌ Resposta incorreta. Revise o procedimento operacional e tente novamente.';
                    feedback.style.color = 'var(--red-alert)';
                }
            });
            container.appendChild(btn);
        });
    }

    function initTrainingModule() {
        renderQuizQuestion();

        document.getElementById('btnNextQuestion')?.addEventListener('click', () => {
            currentQuizIdx = (currentQuizIdx + 1) % quizQuestions.length;
            renderQuizQuestion();
        });

        const certSel = document.getElementById('certOperatorSelect');
        if (certSel) {
            certSel.addEventListener('change', () => {
                const nameEl = document.getElementById('certStudentName');
                if (nameEl) nameEl.textContent = certSel.value;
            });
        }

        document.getElementById('btnPrintCert')?.addEventListener('click', () => {
            document.body.classList.remove('printing-report');
            window.print();
        });
    }

    // ==========================================================================
    // 13. MÓDULO 6: HISTÓRICO, EXPORTAÇÃO CSV & IMPRESSÃO DE LAUDO A4 CORRIGIDA
    // ==========================================================================
    function renderTraceabilityTable(filterText = '') {
        const tbody = document.getElementById('traceabilityTableBody');
        if (!tbody) return;
        tbody.innerHTML = '';
        const search = filterText.toLowerCase();

        state.traceabilityLogs.forEach(row => {
            const match =
                row.serial.toLowerCase().includes(search) ||
                row.lote.toLowerCase().includes(search) ||
                row.piece.toLowerCase().includes(search) ||
                row.operator.toLowerCase().includes(search) ||
                row.sector.toLowerCase().includes(search);

            if (!match) return;

            const isNonConform = row.status === 'NÃO CONFORME';
            const badgeClass = isNonConform ? 'non-conform' : 'conform';

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><code>${row.serial}</code></td>
                <td>${row.lote}</td>
                <td><strong>${row.piece}</strong></td>
                <td>${row.sector}</td>
                <td>${row.operator}</td>
                <td class="highlight-green">${row.start}</td>
                <td class="highlight-green">${row.end}</td>
                <td><strong>${row.cycle}</strong></td>
                <td><code>${row.measured}</code></td>
                <td><span class="feed-result-badge ${badgeClass}">${row.status}</span></td>
            `;
            tbody.appendChild(tr);
        });
    }

    function exportToCSV() {
        let csvContent = '\uFEFFSerial;Lote;Peca;Setor;Operador;Inicio;Fim;TempoCiclo;AfericaoCamera;Laudo\r\n';
        state.traceabilityLogs.forEach(r => {
            csvContent += [
                r.serial,
                r.lote,
                `"${r.piece}"`,
                `"${r.sector}"`,
                `"${r.operator}"`,
                r.start,
                r.end,
                r.cycle,
                `"${r.measured}"`,
                r.status
            ].join(';') + '\r\n';
        });

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `RASTREMEYTAL_Rastreabilidade_${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        playSound('finish');
        showToast('📥 Planilha CSV exportada com sucesso!', 'success');
        addSupervisorLog('📥 Relatório completo de rastreabilidade exportado para Excel (CSV).');
    }

    function openReportModal() {
        const modal = document.getElementById('reportModal');
        const content = document.getElementById('modalReportContent');
        if (!modal || !content) return;

        const logs = state.traceabilityLogs;
        const total = logs.length;
        const conformCount = logs.filter(l => l.status !== 'NÃO CONFORME').length;
        const rate = total > 0 ? ((conformCount / total) * 100).toFixed(1) : '100.0';

        const rowsHtml = logs.map(r => `
            <tr>
                <td>${r.serial}</td>
                <td>${r.lote}</td>
                <td>${r.piece}</td>
                <td>${r.sector}</td>
                <td>${r.operator}</td>
                <td>${r.start} - ${r.end} (${r.cycle})</td>
                <td>${r.measured}</td>
                <td><strong>${r.status}</strong></td>
            </tr>
        `).join('');

        content.innerHTML = `
            <div style="padding: 14px; border-radius: 8px; border: 1px solid var(--border-subtle); font-size: 0.84rem; line-height: 1.6;">
                <h4 style="margin-bottom: 6px; font-size: 1.05rem;">LAUDO TÉCNICO METROLÓGICO — RASTREMEYTAL INDÚSTRIA 4.0</h4>
                <p><strong>DATA E HORA DE EMISSÃO:</strong> ${new Date().toLocaleDateString('pt-BR')} às ${getTimestamp()}</p>
                <p><strong>TOTAL DE REGISTROS AUDITADOS:</strong> ${total} operações rastreadas (${conformCount} conformes / ${total - conformCount} não conformes)</p>
                <p><strong>ÍNDICE REAL DE CONFORMIDADE DIMENSIONAL:</strong> ${rate}%</p>
                <p><strong>ESTAÇÃO DE VISÃO ATIVA:</strong> Câmera Única CAM-01 | Motor IA: ${state.activeModelName}</p>
                <hr style="border: 0; border-top: 1px dashed var(--border-subtle); margin: 12px 0;">
                <table class="industrial-table" style="margin-top: 8px; font-size: 0.76rem;">
                    <thead>
                        <tr>
                            <th>Serial</th>
                            <th>Lote</th>
                            <th>Peça</th>
                            <th>Setor</th>
                            <th>Operador</th>
                            <th>Janela / Ciclo</th>
                            <th>Medição IA</th>
                            <th>Laudo</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </div>
        `;

        modal.classList.add('active');
        playSound('beep');
    }

    function closeReportModal() {
        document.getElementById('reportModal')?.classList.remove('active');
        document.body.classList.remove('printing-report');
    }

    function initAuditModule() {
        renderTraceabilityTable();

        const searchInput = document.getElementById('auditSearchInput');
        if (searchInput) {
            searchInput.addEventListener('input', () => renderTraceabilityTable(searchInput.value));
        }

        document.getElementById('btnExportCsv')?.addEventListener('click', exportToCSV);
        document.getElementById('btnPrintAudit')?.addEventListener('click', openReportModal);
        document.getElementById('modalCloseBtn')?.addEventListener('click', closeReportModal);
        document.getElementById('btnCloseReportSecondary')?.addEventListener('click', closeReportModal);

        document.getElementById('btnTriggerPrintReport')?.addEventListener('click', () => {
            document.body.classList.add('printing-report');
            window.print();
            setTimeout(() => document.body.classList.remove('printing-report'), 500);
        });
    }

    // ==========================================================================
    // 14. ATUALIZAÇÃO GERAL E BOOTSTRAP DO SISTEMA
    // ==========================================================================
    function refreshAllUI() {
        populatePieceSelects();
        populateOperatorSelects();
        [1, 2, 3].forEach(id => syncSectorNominalMeasurements(id));
        updateIHMVisualState();
        updateVisionHUD();
        updateSupervisorModule();
        renderTraceabilityTable();
    }

    function initSystem() {
        loadLocalState();
        updateClock();
        setInterval(updateClock, 1000);

        const soundBtn = document.getElementById('soundToggleBtn');
        if (soundBtn) {
            soundBtn.addEventListener('click', () => {
                initAudio();
                state.soundEnabled = !state.soundEnabled;
                soundBtn.textContent = state.soundEnabled ? '🔊 Áudio: Ativo' : '🔇 Áudio: Mudo';
                soundBtn.classList.toggle('active', state.soundEnabled);
                if (state.soundEnabled) playSound('beep');
            });
        }

        initNavigation();
        refreshAllUI();
        initIHMModule();
        initVisionModule();
        initPieceTrainingModule();
        initManagementModule();
        initTrainingModule();
        initAuditModule();

        // Conecta ao backend Python YOLO imediatamente e monitora a cada 2.5s
        syncFromBackendOnBoot();
        pollBackendStatus();
        setInterval(pollBackendStatus, 2500);

        console.log('RASTREMEYTAL 4.0 + Ultralytics YOLO inicializado com sucesso.');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSystem);
    } else {
        initSystem();
    }
})();
