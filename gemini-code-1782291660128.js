// --- STATE MANAGEMENT SYSTEM ---
const STATE = {
    allData: [],
    loading: true,
    refreshing: false,
    activeTab: 'dashboard',
    selectedMonth: 'SEMUA',
    selectedForm: 'TINGKATAN 1',
    selectedClassData: null,
    selectedCategory: 'students',
    searchQuery: '',
    selectedStudentHistory: [],
    monthsList: [],
    formsList: []
};

const BULAN_ORDER = ["JANUARI", "FEBRUARI", "MAC", "APRIL", "MEI", "JUN", "JULAI", "OGOS", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DISEMBER"];

const CATEGORIES_DEF = [
    { key: 'Khatam', label: 'Khatam', color: '#D4AF37', cssClass: 'khatam' },
    { key: 'Cemerlang', label: 'Cemerlang', color: '#1B5E20', cssClass: 'cemerlang' },
    { key: 'Baik', label: 'Baik', color: '#4CAF50', cssClass: 'baik' },
    { key: 'Sederhana', label: 'Sederhana', color: '#F59E0B', cssClass: 'sederhana' },
    { key: 'Lemah', label: 'Lemah', color: '#EF4444', cssClass: 'lemah' }
];

// --- HELPER: CSV PARSER ---
function parseCSV(text) {
    let p = '', row = [''], ret = [row], i = 0, r = 0, s = true, l;
    for (l of text) {
        if ('"' === l) {
            if (s && l === p) row[i] += l;
            s = !s;
        } else if (',' === l && s) l = row[++i] = '';
        else if ('\n' === l && s) {
            if ('\r' === p) row[i] = row[i].slice(0, -1);
            row = ret[++r] = [l = '']; i = 0;
        } else row[i] += l;
        p = l;
    }
    const headers = ret[0].map(h => h.trim().toUpperCase());
    const data = [];
    for (let j = 1; j < ret.length; j++) {
        if (ret[j].length === 1 && ret[j][0] === '') continue;
        const obj = {};
        headers.forEach((h, index) => {
            obj[h] = ret[j][index] ? ret[j][index].trim() : '';
        });
        data.push(obj);
    }
    return data;
}

// --- LOGIK "DETECT DULU": KHATAM PALING TINGGI ---
function getPrestasiCategory(d) {
    const tarikhVal = (d['TARIKH'] || '').toString().trim();
    const khatamVal = (d['KHATAM'] || '').toString().trim().toUpperCase();
    const prestasiVal = (d['PRESTASI'] || '').toString().trim().toUpperCase();

    const adaTarikhSah = tarikhVal !== '' && tarikhVal !== '-' && tarikhVal.length > 2 && tarikhVal.toUpperCase() !== 'BELUM';
    const adaTandaYa = khatamVal === 'YA' || khatamVal === 'Y' || khatamVal === 'KHATAM' || prestasiVal === 'KHATAM' || prestasiVal === 'AL-HAFIZ';

    if (adaTarikhSah || adaTandaYa) return 'Khatam';

    if (prestasiVal.includes('CEMERLANG')) return 'Cemerlang';
    if (prestasiVal.includes('BAIK')) return 'Baik';
    if (prestasiVal.includes('SEDERHANA')) return 'Sederhana';
    if (prestasiVal.includes('LEMAH')) return 'Lemah';
    
    const pNum = parseFloat(prestasiVal.replace(/[^0-9.]/g, ''));
    if (!isNaN(pNum)) {
        if (pNum >= 80) return 'Cemerlang';
        if (pNum >= 60) return 'Baik';
        if (pNum >= 40) return 'Sederhana';
    }
    return 'Lemah';
}

function getKhatamDate(d) {
    const tarikhVal = (d['TARIKH'] || '').toString().trim();
    if (tarikhVal !== '' && tarikhVal !== '-' && tarikhVal.length > 2 && tarikhVal.toUpperCase() !== 'BELUM') {
        return tarikhVal;
    }
    return null;
}

function getNormalizedTingkatan(t) {
    if (!t) return 'LAIN';
    const match = t.toString().match(/\d+/);
    return match ? `TINGKATAN ${match[0]}` : t.toString().toUpperCase();
}

// --- AMBIL DATA DARI LIVE GOOGLE SHEET ---
async function loadData(isRefresh = false) {
    if (isRefresh) {
        STATE.refreshing = true;
        document.getElementById('icon-refresh').classList.add('animate-spin');
    } else {
        STATE.loading = true;
        document.getElementById('loading-screen').style.display = 'flex';
    }

    try {
        const t = new Date().getTime();
        const url = `https://docs.google.com/spreadsheets/d/e/2PACX-1vSMyYaCyWqGLtH2CmeJkRBxvQw9h5MnneHyLJkWr1OqSihN1f7SnZgfqCNagYCznqMwX5hjznw6Glg2/pub?output=csv&cache=${t}`;
        const res = await fetch(url);
        const txt = await res.text();
        
        STATE.allData = parseCSV(txt);
        
        // Proses senarai dropdown
        STATE.monthsList = [...new Set(STATE.allData.map(d => d.BULAN?.toUpperCase()).filter(Boolean))]
            .sort((a,b) => BULAN_ORDER.indexOf(a) - BULAN_ORDER.indexOf(b));
            
        STATE.formsList = [...new Set(STATE.allData.map(d => getNormalizedTingkatan(d.TINGKATAN)).filter(f => f !== 'LAIN'))]
            .sort((a,b) => (parseInt(a.match(/\d+/)) || 0) - (parseInt(b.match(/\d+/)) || 0));

        if (STATE.formsList.length > 0 && !STATE.formsList.includes(STATE.selectedForm)) {
            STATE.selectedForm = STATE.formsList[0];
        }

        populateDropdowns();
        renderUI();
    } catch (e) {
        console.error("Gagal mendapatkan pangkalan data spreadsheet:", e);
    } finally {
        STATE.loading = false;
        STATE.refreshing = false;
        document.getElementById('loading-screen').style.display = 'none';
        document.getElementById('icon-refresh').classList.remove('animate-spin');
    }
}

// --- ISI PILIHAN DROPDOWN ---
function populateDropdowns() {
    const selectMonth = document.getElementById('select-month');
    selectMonth.innerHTML = '<option value="SEMUA">SEMUA REKOD BULAN</option>';
    STATE.monthsList.forEach(m => {
        selectMonth.innerHTML += `<option value="${m}">${m}</option>`;
    });
    selectMonth.value = STATE.selectedMonth;

    const selectForm = document.getElementById('select-form');
    selectForm.innerHTML = '';
    STATE.formsList.forEach(f => {
        selectForm.innerHTML += `<option value="${f}">${f}</option>`;
    });
    selectForm.value = STATE.selectedForm;
    
    // Bina Header Jadual Analisis Dinamik sekali
    const headRow = document.getElementById('table-head-row');
    headRow.innerHTML = '<th class="rounded-tl">Nama Kelas</th>';
    CATEGORIES_DEF.forEach(c => {
        headRow.innerHTML += `<th class="text-center ${c.key === 'Khatam' ? 'text-gold' : ''}">${c.label}</th>`;
    });
    headRow.innerHTML += '<th class="bg-dark text-center rounded-tr">Jumlah</th>';

    // Bina Petunjuk Carta Dinamik
    const legends = document.getElementById('chart-legends');
    legends.innerHTML = '';
    CATEGORIES_DEF.forEach(cat => {
        legends.innerHTML += `
            <div class="legend-item">
                <span class="legend-color" style="background-color: ${cat.color}"></span>
                ${cat.label}
            </div>
        `;
    });
}

// --- INTERFACES ROUTING CONTROL (TAB) ---
function switchTab(tabId) {
    STATE.activeTab = tabId;
    document.getElementById('btn-tab-dashboard').classList.toggle('active', tabId === 'dashboard');
    document.getElementById('btn-tab-carian').classList.toggle('active', tabId === 'carian');
    
    document.getElementById('tab-dashboard').style.display = tabId === 'dashboard' ? 'flex' : 'none';
    document.getElementById('tab-carian').style.display = tabId === 'carian' ? 'flex' : 'none';
    
    if(tabId === 'carian') {
        document.getElementById('input-search').value = '';
        document.getElementById('search-suggestions').style.display = 'none';
    }
}

function handleMonthChange(val) {
    STATE.selectedMonth = val;
    document.getElementById('lbl-selected-month').innerText = val;
    renderUI();
}

function handleFormChange(val) {
    STATE.selectedForm = val;
    renderUI();
}

// --- ENGINE RE-RENDER DASHBOARD UTAMA ---
function renderUI() {
    renderStackedChart();
    renderClassAnalysisTable();
    lucide.createIcons(); // Nyalakan ikon baharu jika ada pepijat DOM terpilih
}

// --- DRAWING STACKED BAR CHART (PURE SVG) ---
function renderStackedChart() {
    const svg = document.getElementById('stacked-bar-chart');
    svg.innerHTML = ''; // Kosongkan elemen lama

    if (STATE.allData.length === 0) {
        svg.innerHTML = `<text x="450" y="200" text-anchor="middle" font-weight="500" fill="#64748b">Memproses data...</text>`;
        return;
    }

    // Kira data per-Tingkatan
    const filtered = STATE.selectedMonth === 'SEMUA' ? STATE.allData : STATE.allData.filter(d => d.BULAN?.toUpperCase() === STATE.selectedMonth);
    
    const chartData = STATE.formsList.map(f => {
        const counts = { Khatam: 0, Cemerlang: 0, Baik: 0, Sederhana: 0, Lemah: 0 };
        filtered.filter(d => getNormalizedTingkatan(d.TINGKATAN) === f).forEach(d => {
            counts[getPrestasiCategory(d)]++;
        });
        return {
            label: f,
            totalPelajar: Object.values(counts).reduce((a, b) => a + b, 0),
            categories: CATEGORIES_DEF.map(c => ({ name: c.label, value: counts[c.key], color: c.color }))
        };
    });

    const maxTotal = Math.max(...chartData.map(g => g.totalPelajar), 5);
    const chartWidth = 900, chartHeight = 400;
    const margin = { top: 60, right: 30, bottom: 50, left: 30 };
    const innerWidth = chartWidth - margin.left - margin.right;
    const innerHeight = chartHeight - margin.top - margin.bottom;
    const barWidth = (innerWidth / chartData.length) * 0.45;

    const tooltipDiv = document.getElementById('chart-tooltip');

    chartData.forEach((group, gIdx) => {
        const centerX = margin.left + (gIdx * (innerWidth / chartData.length)) + (innerWidth / chartData.length / 2);
        let currentY = margin.top + innerHeight;
        
        // Buat Kumpulan Grafik (<g>)
        const gNode = document.createElementNS("http://www.w3.org/2000/svg", "g");

        // Susunan Lukisan (Bawah ke Atas): Lemah -> Sederhana -> Baik -> Cemerlang -> Khatam
        const stackOrder = [...group.categories].reverse();

        stackOrder.forEach((cat) => {
            if (cat.value === 0) return;

            const h = (cat.value / maxTotal) * innerHeight;
            const y = currentY - h;
            currentY = y;

            const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
            rect.setAttribute("x", centerX - barWidth / 2);
            rect.setAttribute("y", y);
            rect.setAttribute("width", barWidth);
            rect.setAttribute("height", h);
            rect.setAttribute("fill", cat.color);
            rect.setAttribute("rx", "3");
            rect.setAttribute("class", "chart-rect");
            rect.style.cursor = "pointer";
            rect.style.stroke = "white";
            rect.style.strokeWidth = "2px";
            rect.style.opacity = "0.9";

            // Event Tooltip Custom Floating
            rect.addEventListener('mousemove', (e) => {
                rect.style.opacity = "1";
                tooltipDiv.style.display = 'block';
                tooltipDiv.style.left = e.clientX + 'px';
                tooltipDiv.style.top = e.clientY + 'px';
                tooltipDiv.style.backgroundColor = cat.color;
                tooltipDiv.style.color = 'white';
                tooltipDiv.innerText = `${cat.name}: ${cat.value} Pelajar`;
            });

            rect.addEventListener('mouseleave', () => {
                rect.style.opacity = "0.9";
                tooltipDiv.style.display = 'none';
            });

            gNode.appendChild(rect);
        });

        // Teks Label Tingkatan (X-Axis)
        const txtForm = document.createElementNS("http://www.w3.org/2000/svg", "text");
        txtForm.setAttribute("x", centerX);
        txtForm.setAttribute("y", chartHeight - 15);
        txtForm.setAttribute("text-anchor", "middle");
        txtForm.setAttribute("fill", "#0B4619");
        txtForm.setAttribute("font-size", "12px");
        txtForm.setAttribute("font-weight", "bold");
        txtForm.textContent = group.label;
        gNode.appendChild(txtForm);

        // Teks Jumlah Pelajar Atas Tiang
        const txtTotal = document.createElementNS("http://www.w3.org/2000/svg", "text");
        txtTotal.setAttribute("x", centerX);
        txtTotal.setAttribute("y", currentY - 12);
        txtTotal.setAttribute("text-anchor", "middle");
        txtTotal.setAttribute("fill", "#64748b");
        txtTotal.setAttribute("font-size", "11px");
        txtTotal.setAttribute("font-weight", "600");
        txtTotal.textContent = `${group.totalPelajar} PELAJAR`;
        gNode.appendChild(txtTotal);

        svg.appendChild(gNode);
    });
}

// --- RENDER JADUAL ANALISIS KELAS ---
function renderClassAnalysisTable() {
    const tbody = document.getElementById('class-analysis-tbody');
    tbody.innerHTML = '';

    const filtered = STATE.allData.filter(d => 
        (STATE.selectedMonth === 'SEMUA' || d.BULAN?.toUpperCase() === STATE.selectedMonth) && 
        (getNormalizedTingkatan(d.TINGKATAN) === STATE.selectedForm)
    );

    const classMap = {};
    filtered.forEach(d => {
        const cls = d.KELAS?.toUpperCase() || 'TIADA KELAS';
        if (!classMap[cls]) {
            classMap[cls] = { name: cls, students: [], Khatam: [], Cemerlang: [], Baik: [], Sederhana: [], Lemah: [] };
        }
        classMap[cls].students.push(d);
        classMap[cls][getPrestasiCategory(d)].push(d);
    });

    const sortedClasses = Object.values(classMap).sort((a, b) => a.name.localeCompare(b.name));

    if(sortedClasses.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${CATEGORIES_DEF.length + 2}" class="text-center" style="padding: 24px; color: #94a3b8; font-weight:600;">TIADA DATA UNTUK BULAN/TINGKATAN INI</td></tr>`;
        return;
    }

    sortedClasses.forEach(cls => {
        let trHtml = `<tr>`;
        trHtml += `<td class="class-name-click" onclick="openModal('${encodeURIComponent(JSON.stringify(cls))}', 'students')">${cls.name}</td>`;
        
        CATEGORIES_DEF.forEach(c => {
            const count = cls[c.key].length;
            if(count > 0) {
                trHtml += `
                    <td class="text-center">
                        <button class="cell-badge-btn active-btn" onclick="openModal('${encodeURIComponent(JSON.stringify(cls))}', '${c.key}')">
                            ${count}
                        </button>
                    </td>`;
            } else {
                trHtml += `<td class="text-center"><button class="cell-badge-btn disabled-btn">0</button></td>`;
            }
        });

        trHtml += `<td class="total-cell-click" onclick="openModal('${encodeURIComponent(JSON.stringify(cls))}', 'students')">${cls.students.length}</td>`;
        trHtml += `</tr>`;
        
        tbody.innerHTML += trHtml;
    });
}

// --- LOGIK INTEGRASI CARIAN PROFIL PELAJAR ---
function handleSearchInput(query) {
    STATE.searchQuery = query;
    const container = document.getElementById('search-suggestions');
    
    if (query.trim().length < 2) {
        container.style.display = 'none';
        return;
    }

    const uniqueNames = [...new Set(STATE.allData.map(d => d.NAMA).filter(Boolean))];
    const filteredNames = uniqueNames.filter(n => n.toLowerCase().includes(query.toLowerCase())).slice(0, 25); // Limit 25 matches

    if (filteredNames.length === 0) {
        container.innerHTML = `<div style="padding:12px; font-size:12px; color:#94a3b8; text-align:center; font-weight:600;">TIADA PELAJAR DITEMUI</div>`;
        container.style.display = 'block';
        return;
    }

    container.innerHTML = '';
    filteredNames.forEach(name => {
        const item = document.createElement('div');
        item.className = 'suggestion-item';
        item.innerHTML = `<span>${name}</span> <i data-lucide="chevron-right" style="width:16px; height:16px;" class="text-gold"></i>`;
        item.onclick = () => selectStudent(name);
        container.appendChild(item);
    });
    
    container.style.display = 'block';
    lucide.createIcons();
}

function selectStudent(name) {
    document.getElementById('search-suggestions').style.display = 'none';
    document.getElementById('input-search').value = name;

    const history = STATE.allData.filter(d => d.NAMA === name)
        .sort((a, b) => BULAN_ORDER.indexOf(a.BULAN?.toUpperCase()) - BULAN_ORDER.indexOf(b.BULAN?.toUpperCase()));

    STATE.selectedStudentHistory = history;

    if (history.length === 0) return;

    // Profil Kemaskini
    const baseRecord = history[0];
    document.getElementById('profile-name').innerText = baseRecord.NAMA;
    document.getElementById('profile-class-form').innerText = `${baseRecord.KELAS || 'TIADA KELAS'} • ${getNormalizedTingkatan(baseRecord.TINGKATAN)}`;

    const lastRecord = history[history.length - 1];
    const cat = getPrestasiCategory(lastRecord);
    const tKhatam = getKhatamDate(lastRecord);
    const badgeDiv = document.getElementById('profile-khatam-badge');
    
    if (cat === 'Khatam' && tKhatam) {
        badgeDiv.innerHTML = `<span class="khatam-badge"><i data-lucide="award" style="width:16px; height:16px;"></i> TARIKH KHATAM: ${tKhatam}</span>`;
    } else {
        badgeDiv.innerHTML = '';
    }

    // Muatkan Data Sejarah Bulanan Pelajar
    const tbody = document.getElementById('student-history-tbody');
    tbody.innerHTML = '';

    history.forEach(rec => {
        const currentCat = getPrestasiCategory(rec);
        const isKh = currentCat === 'Khatam';
        const catDef = CATEGORIES_DEF.find(c => c.key === currentCat);

        const lastMs = rec["M/S TERAKHIR UNTUK BULAN INI"]?.toString().replace(/\D/g, '') || '-';
        const totalMs = rec["JUM M/S YANG DI HAFAL"]?.toString().replace(/\D/g, '') || '-';

        tbody.innerHTML += `
            <tr class="${isKh ? 'row-khatam-bg' : ''}">
                <td style="padding: 16px;">
                    <div class="row-bulan-cell">
                        ${isKh ? '<i data-lucide="check-circle-2" class="text-gold" style="width:16px; height:16px;"></i>' : '<span class="row-bullet"></span>'}
                        <span>${rec.BULAN || 'TIADA BULAN'}</span>
                    </div>
                </td>
                <td class="text-center" style="color: #1e40af; font-weight: 600; font-size:16px;">${lastMs}</td>
                <td class="text-center" style="color: #0B4619; font-weight: 700;">${rec["JUZU'"] || '-'}</td>
                <td class="text-center" style="color: #15803d; font-weight: 600; font-size:16px;">${totalMs}</td>
                <td class="text-center">
                    <span class="status-badge ${catDef ? catDef.cssClass : 'lemah'}">${currentCat}</span>
                </td>
            </tr>
        `;
    });

    document.getElementById('student-profile-section').style.display = 'block';
    lucide.createIcons();
}

// --- LOGIK MODAL POPUP DETAIL KELAS Pelajar ---
function openModal(encodedClassObj, category) {
    const cls = JSON.parse(decodeURIComponent(encodedClassObj));
    STATE.selectedClassData = cls;
    STATE.selectedCategory = category;

    document.getElementById('modal-class-name').innerText = cls.name;
    
    const studentsArr = category === 'students' ? cls.students : cls[category];
    const catLabel = category === 'students' ? 'SEMUA PELAJAR' : category.toUpperCase();
    
    document.getElementById('modal-class-subtitle').innerHTML = `Kategori: <span style="color:#0B4619; font-weight:700;">${catLabel}</span> • ${studentsArr.length} PELAJAR`;

    const tbody = document.getElementById('modal-table-tbody');
    tbody.innerHTML = '';

    if (studentsArr.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="text-center" style="padding:32px; color:#94a3b8;">Tiada rekod pelajar ditemui.</td></tr>`;
    } else {
        studentsArr.forEach(s => {
            const currentCat = getPrestasiCategory(s);
            const tKhatam = getKhatamDate(s);
            const isKh = currentCat === 'Khatam';
            const catDef = CATEGORIES_DEF.find(c => c.key === currentCat);

            const lastMs = s["M/S TERAKHIR UNTUK BULAN INI"]?.toString().replace(/\D/g, '') || '0';
            const totalMs = s["JUM M/S YANG DI HAFAL"]?.toString().replace(/\D/g, '') || '0';

            tbody.innerHTML += `
                <tr>
                    <td style="padding: 16px; font-weight: 600; text-transform: uppercase; font-size: 13px;">${s.NAMA || '-'}</td>
                    <td style="padding: 16px; color: #64748b; font-size: 12px; text-transform: uppercase;">${s["GURU TASMI'"] || '-'}</td>
                    <td class="text-center" style="font-weight: 700; color: #0B4619; font-size:16px;">${s["JUZU'"] || '-'}</td>
                    <td class="text-center" style="color: #1d4ed8; font-weight: 600;">${lastMs}</td>
                    <td class="text-center" style="color: #16a34a; font-weight: 600;">${totalMs}</td>
                    <td class="text-center">
                        <div style="display:flex; flex-direction:column; align-items:center; gap: 4px;">
                            <span class="status-badge ${catDef ? catDef.cssClass : 'lemah'}">${currentCat}</span>
                            ${isKh && tKhatam ? `<span class="tarikh-khatam-sub">TK: ${tKhatam}</span>` : ''}
                        </div>
                    </td>
                </tr>
            `;
        });
    }

    document.getElementById('class-detail-modal').style.display = 'flex';
    lucide.createIcons();
}

function closeModal() {
    document.getElementById('class-detail-modal').style.display = 'none';
    STATE.selectedClassData = null;
    STATE.selectedCategory = 'students';
}

// Tutup modal jika pengguna klik di luar kawasan modal box
window.onclick = function(event) {
    const modal = document.getElementById('class-detail-modal');
    if (event.target === modal) {
        closeModal();
    }
};

// --- INITIALIZER SCRIPT ON LOAD ---
document.addEventListener("DOMContentLoaded", () => {
    loadData();
    // Berikan sokongan fallback pada imej logo jika sekiranya fail png tidak ditemui
    const imgLogo = document.getElementById('header-logo');
    if(imgLogo) {
        imgLogo.onerror = function() {
            this.src = "6217417335576922984.jpg";
        };
    }
});