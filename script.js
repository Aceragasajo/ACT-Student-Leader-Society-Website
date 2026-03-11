import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getDatabase, ref, push, onValue, set, remove, update, get, off } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";

const firebaseConfig = {
    apiKey: "AIzaSyDtedJrLhPrlrky44mCKTLfcWw_bbSEclM",
    authDomain: "sls-portal.firebaseapp.com",
    databaseURL: "https://sls-portal-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "sls-portal",
    storageBucket: "sls-portal.firebasestorage.app",
    messagingSenderId: "648336803066",
    appId: "1:648336803066:web:6c0bd584264ed2a19e7543"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

let editingKey = null;
let payments = [];
let target = { cost: 0, students: 0, desc: "" };
let studentRecordsListener = null;

const strandMapping = {
    "STEM": ["ZEUS", "GAIA", "EROS", "APHRODITE", "POSEIDON", "ATHENA", "HADES", "HERA", "HESTIA", "APOLLO"],
    "ABM": ["NEPTHYS", "HATHOR", "HORUS", "TEFNUT", "SERAPIS", "SEKHMET"],
    "HUMSS": ["VULCAN", "JANUS", "NEPTUNE", "MINERVA", "JUPITER", "DIANA", "PLUTO", "MERCURY", "VESTA"],
    "GAS": ["BATHALA", "APOLAKI"],
    "TVL-ICT (CA/CP)": ["THOR", "LOKI", "FREYA", "SKADI", "HEIMDALL", "FREY", "FORSETI"],
    "TVL-ICT (HS)": ["VISERYS"],
    "TVL-HE": ["VIDAR", "SIF", "VALI", "AEGIR", "HERMOD", "SOL", "NJORD", "HOENIR", "NERTHUS"],
    "AD": ["DAENERYS"]
};

// --- AUTHENTICATION ---
// --- AUTHENTICATION with specific sections and show password ---
window.login = () => {
    const u = document.getElementById("username").value.trim().toUpperCase();
    const p = document.getElementById("password").value.trim();
    
    // Get error message element
    const errorMsg = document.getElementById("errorMessage");
    
    // List of valid sections
    const validSections = [
        "ZEUS", "GAIA", "EROS", "APHRODITE", "POSEIDON", "ATHENA", "HADES", "HERA", "HESTIA", "APOLLO",
        "NEPTHYS", "HATHOR", "HORUS", "TEFNUT", "SERAPIS", "SEKHMET",
        "VULCAN", "JANUS", "NEPTUNE", "MINERVA", "JUPITER", "DIANA", "PLUTO", "MERCURY", "VESTA",
        "BATHALA", "APOLAKI",
        "THOR", "LOKI", "FREYA", "SKADI", "HEIMDALL", "FREY", "FORSETI",
        "VISERYS",
        "VIDAR", "SIF", "VALI", "AEGIR", "HERMOD", "SOL", "NJORD", "HOENIR", "NERTHUS",
        "DAENERYS"
    ];
    
    // Admin login
    if (u === "ADMIN" && p === "admin123") { 
        localStorage.setItem("userRole", "ADMIN"); 
        window.location.href = "admin.html"; 
    } 
    // Section login - check if username is in valid sections list
    else if (p === "student123" && validSections.includes(u)) { 
        localStorage.setItem("userRole", u);
        window.location.href = "student.html"; 
    } else { 
        // Show error message
        if (errorMsg) {
            errorMsg.style.display = "block";
            errorMsg.textContent = "Invalid credentials. Please check your username and password.";
        } else {
            alert("Invalid credentials. Please try again.");
        }
    }
};

window.confirmLogout = () => {
    if(confirm("Sign out?")) { 
        localStorage.clear(); 
        window.location.replace("index.html"); 
    }
};

// --- TAB SWITCHING ---
window.switchTab = (tab) => {
    const paymentsSection = document.getElementById("payments-section");
    const studentsSection = document.getElementById("students-section");
    const tabPayments = document.getElementById("tab-payments");
    const tabStudents = document.getElementById("tab-students");
    
    if (tab === 'payments') {
        paymentsSection.style.display = "block";
        studentsSection.style.display = "none";
        tabPayments.classList.add("active");
        tabStudents.classList.remove("active");
        loadAdminPayments();
    } else {
        paymentsSection.style.display = "none";
        studentsSection.style.display = "block";
        tabPayments.classList.remove("active");
        tabStudents.classList.add("active");
        setupStudentRecordsListener();
    }
};

// --- REAL-TIME DATA SYNC ---
onValue(ref(db, 'target'), (snap) => {
    target = snap.val() || { cost: 0, students: 0, desc: "" };
    refreshViews();
});

onValue(ref(db, 'payments'), (snapshot) => {
    const data = snapshot.val();
    payments = [];
    if (data) {
        Object.keys(data).forEach(key => payments.push({ 
            firebaseKey: key, 
            ...data[key],
            contribution: parseFloat(data[key].contribution) || 0,
            totalStudents: parseInt(data[key].totalStudents) || 0,
            amountPaid: parseFloat(data[key].amountPaid) || 0
        }));
    }
    refreshViews();
});

function refreshViews() {
    if (window.location.href.includes("admin.html")) window.loadAdmin();
    if (window.location.href.includes("student.html")) {
        window.loadStudentView();
        loadAdminPayments();
    }
}

// --- SAVE PAYMENT (Admin) ---
window.savePayment = async () => {
    if (!document.getElementById("studentID").value || 
        !document.getElementById("name").value || 
        !document.getElementById("strand").value || 
        !document.getElementById("section").value || 
        !document.getElementById("eventType").value ||
        !document.getElementById("contribution").value ||
        !document.getElementById("totalStudents").value ||
        !document.getElementById("amountPaid").value) {
        alert("Please fill in all fields");
        return;
    }

    const contribution = parseFloat(document.getElementById("contribution").value);
    const totalStudents = parseInt(document.getElementById("totalStudents").value);
    const amountPaid = parseFloat(document.getElementById("amountPaid").value);
    const totalAmount = contribution * totalStudents;
    const balance = totalAmount - amountPaid;
    const remarks = balance <= 0 ? "FULLY PAID" : "BALANCE";

    const data = {
        studentID: document.getElementById("studentID").value,
        name: document.getElementById("name").value,
        strand: document.getElementById("strand").value,
        section: document.getElementById("section").value,
        eventType: document.getElementById("eventType").value,
        contribution: contribution,
        totalStudents: totalStudents,
        totalAmount: totalAmount,
        amountPaid: amountPaid,
        balance: balance < 0 ? 0 : balance,
        remarks: remarks,
        datePaid: document.getElementById("paymentDate").value || new Date().toISOString().split('T')[0]
    };

    if (editingKey) {
        await update(ref(db, 'payments/' + editingKey), data);
        editingKey = null;
        alert("Record Updated!");
    } else {
        await push(ref(db, 'payments'), data);
        alert("Record Saved!");
    }
    
    document.getElementById("studentID").value = "";
    document.getElementById("name").value = "";
    document.getElementById("strand").value = "";
    document.getElementById("section").value = "";
    document.getElementById("eventType").value = "";
    document.getElementById("contribution").value = "";
    document.getElementById("totalStudents").value = "";
    document.getElementById("amountPaid").value = "";
    document.getElementById("paymentDate").value = "";
};

// --- ADMIN DASHBOARD ---
window.loadAdmin = () => {
    const tbody = document.getElementById("adminTableBody");
    const grid = document.getElementById("sectionStatusGrid");
    if (!tbody) return;

    const search = (document.getElementById("adminSearch")?.value || "").toUpperCase();
    const dF = document.getElementById("adminDateFilter")?.value || "";
    const summaryDateFilter = document.getElementById("statusDateFilter")?.value || "";

    tbody.innerHTML = "";
    
    let paymentsToShow = dF ? payments.filter(p => p.datePaid === dF) : payments;
    
    paymentsToShow.forEach((p) => {
        if (!search || p.name.toUpperCase().includes(search) || p.studentID.toUpperCase().includes(search) || p.section.toUpperCase().includes(search)) {
            tbody.innerHTML += `<tr>
                <td>${p.datePaid}</td>
                <td>${p.studentID}</td>
                <td>${p.name}</td>
                <td>${p.eventType || '--'}</td>
                <td>${p.strand}</td>
                <td>${p.section}</td>
                <td>₱${p.contribution.toFixed(2)}</td>
                <td style="text-align:center;">${p.totalStudents}</td>
                <td>₱${p.totalAmount.toFixed(2)}</td>
                <td>₱${p.amountPaid.toFixed(2)}</td>
                <td>${p.balance > 0 ? '₱' + p.balance.toFixed(2) : '-'}</td>
                <td><span class="badge ${p.remarks === 'FULLY PAID' ? 'badge-success' : 'badge-warning'}">${p.remarks}</span></td>
                <td>
                    <button onclick="window.editRecord('${p.firebaseKey}')" style="background:#3b82f6; color:white; border:none; padding:4px 8px; border-radius:4px; margin-right:5px;">Edit</button>
                    <button onclick="window.deleteRecord('${p.firebaseKey}')" style="background:#ef4444; color:white; border:none; padding:4px 8px; border-radius:4px;">Delete</button>
                </td>
            </tr>`;
        }
    });

    if (grid) {
        grid.innerHTML = "";
        
        let summaryPayments = summaryDateFilter ? payments.filter(p => p.datePaid === summaryDateFilter) : payments;
        
        let sectionSummary = {};
        summaryPayments.forEach(p => {
            if (!sectionSummary[p.section]) {
                sectionSummary[p.section] = {
                    strand: p.strand,
                    section: p.section,
                    payments: [],
                    totalBalance: 0,
                    hasBalance: false,
                    events: new Set()
                };
            }
            sectionSummary[p.section].payments.push(p);
            sectionSummary[p.section].events.add(p.eventType || 'Unknown');
            if (p.balance > 0) {
                sectionSummary[p.section].hasBalance = true;
                sectionSummary[p.section].totalBalance += p.balance;
            }
        });
        
        grid.innerHTML += `<div style="grid-column:1/-1; padding:10px; background:#f3f4f6; border-radius:4px; margin-bottom:15px; color:#000000;">
            <strong style="color:#000000;">Showing:</strong> <span style="color:#000000;">${summaryDateFilter ? new Date(summaryDateFilter).toLocaleDateString() : 'ALL RECORDS'}</span>
            ${summaryDateFilter ? `<button onclick="window.resetStatusFilter()" style="margin-left:10px; padding:4px 10px; background:#dc2626; color:white; border:none; border-radius:4px; cursor:pointer;">Show All</button>` : ''}
        </div>`;
        
        let strands = {};
        Object.values(sectionSummary).forEach(sec => {
            if (!strands[sec.strand]) strands[sec.strand] = [];
            strands[sec.strand].push(sec);
        });
        
        if (Object.keys(strands).length === 0) {
            grid.innerHTML += `<div style="grid-column:1/-1; text-align:center; padding:40px; color:#000000;">No payments found</div>`;
        } else {
            Object.keys(strands).sort().forEach(strand => {
                grid.innerHTML += `<div style="grid-column:1/-1; background:#e5e7eb; color:#000000; padding:10px; font-weight:600; margin-top:15px; border-radius:4px;">${strand}</div>`;
                
                strands[strand].sort((a, b) => a.section.localeCompare(b.section)).forEach(sec => {
                    const paymentsWithBalance = sec.payments.filter(p => p.balance > 0);
                    const latestPayment = sec.payments.sort((a,b) => b.datePaid.localeCompare(a.datePaid))[0];
                    
                    let reasonHTML = "";
                    if (sec.hasBalance) {
                        reasonHTML = `<div style="margin-top:10px; background:#fff3cd; padding:10px; border-radius:4px; font-size:12px; color:#000000;">
                            <strong style="color:#000000;">Balance Details:</strong><br>`;
                        paymentsWithBalance.forEach(p => {
                            reasonHTML += `• ${p.eventType || 'Event'}: ₱${p.balance.toFixed(2)} remaining<br>`;
                        });
                        reasonHTML += `</div>`;
                    }
                    
                    grid.innerHTML += `
                        <div style="border:1px solid #e5e7eb; border-radius:6px; padding:15px; background:white; cursor:pointer;" onclick="window.filterBySection('${sec.section}')">
                            <div style="font-weight:600; font-size:16px; margin-bottom:5px; color:#000000;">${sec.section}</div>
                            <div style="font-size:13px; color:#4b5563; margin-bottom:5px;">Latest: ${latestPayment.datePaid}</div>
                            <div style="font-size:18px; font-weight:600; color:${sec.hasBalance ? '#b85e00' : '#166534'};">${sec.hasBalance ? 'Has Balance' : 'Fully Paid'}</div>
                            ${sec.hasBalance ? `<div style="font-size:16px; font-weight:600; color:#b85e00;">Balance: ₱${sec.totalBalance.toFixed(2)}</div>` : ''}
                            ${reasonHTML}
                        </div>`;
                });
            });
        }
    }
    
    document.getElementById("recordCount").textContent = `Total: ${payments.length}`;
};

window.filterBySection = (section) => {
    document.getElementById("adminSearch").value = section;
    window.loadAdmin();
};

// --- FIXED PRINT FUNCTION - NO CLASSMATES SHOWN ---
window.generateReport = (mode) => {
    const filterDate = document.getElementById("printDateFilter").value;
    if (!filterDate) { 
        alert("Please select a date in the print section first."); 
        return; 
    }

    const displayMonth = new Date(filterDate).toLocaleString('default', { month: 'long' }).toUpperCase();
    const displayYear = new Date(filterDate).getFullYear();
    
    const perStudentCost = target.cost || 0;
    const numStudents = target.students || 0;
    const quotaPerSection = perStudentCost * numStudents;

    let filtered = payments.filter(p => {
        if (mode === 'daily') return p.datePaid === filterDate;
        if (mode === 'monthly') return p.datePaid.startsWith(filterDate.substring(0, 7));
        return true;
    });

    let strandGroups = {};
    filtered.forEach(p => {
        if (!strandGroups[p.strand]) strandGroups[p.strand] = [];
        strandGroups[p.strand].push(p);
    });

    let html = `
        <div style="text-align:center; margin-bottom:30px;">
            <h2>ASIAN COLLEGE OF TECHNOLOGY</h2>
            <h1>${displayMonth} ${displayYear}</h1>
            <h3>${mode.toUpperCase()} COLLECTION REPORT</h3>
            <p>Quota: ₱${perStudentCost} × ${numStudents} = ₱${quotaPerSection} per section</p>
            <hr>
        </div>`;

    if (filtered.length === 0) {
        html += `<p style="text-align:center; padding:40px;">No payments found for the selected date.</p>`;
    } else {
        Object.keys(strandGroups).sort().forEach(strand => {
            let sections = {};
            strandGroups[strand].forEach(p => {
                if (!sections[p.section]) sections[p.section] = [];
                sections[p.section].push(p);
            });
            
            html += `<h4 style="margin-top:20px;">STRAND: ${strand}</h4>`;
            
            html += `
                <table style="width:100%; border-collapse:collapse; border:1px solid #000; margin-bottom:20px;">
                    <thead>
                        <tr style="background:#f0f0f0;">
                            <th style="border:1px solid #000; padding:8px;">SECTION</th>
                            <th style="border:1px solid #000; padding:8px;">PAYEE</th>
                            <th style="border:1px solid #000; padding:8px;">CONTRIBUTION/EVENT</th>
                            <th style="border:1px solid #000; padding:8px;">CONTRIBUTION</th>
                            <th style="border:1px solid #000; padding:8px;">STUDENTS</th>
                            <th style="border:1px solid #000; padding:8px;">TOTAL</th>
                            <th style="border:1px solid #000; padding:8px;">PAID</th>
                            <th style="border:1px solid #000; padding:8px;">BALANCE</th>
                            <th style="border:1px solid #000; padding:8px;">REMARKS</th>
                        </tr>
                    </thead>
                    <tbody>`;
            
            let strandTotalAmount = 0;
            let strandTotalPaid = 0;
            let strandTotalBalance = 0;
            
            Object.keys(sections).sort().forEach(section => {
                sections[section].forEach(p => {
                    strandTotalAmount += p.totalAmount;
                    strandTotalPaid += p.amountPaid;
                    strandTotalBalance += p.balance;
                    
                    const balance = p.balance > 0 ? `₱${p.balance.toFixed(2)}` : '-';
                    const remarksBg = p.remarks === 'FULLY PAID' ? '#10b981' : '#f59e0b';
                    
                    html += `
                        <tr>
                            <td style="border:1px solid #000; padding:8px;">${p.section}</td>
                            <td style="border:1px solid #000; padding:8px;">${p.name}</td>
                            <td style="border:1px solid #000; padding:8px;">${p.eventType || '—'}</td>
                            <td style="border:1px solid #000; padding:8px;">₱${p.contribution.toFixed(2)}</td>
                            <td style="border:1px solid #000; padding:8px; text-align:center;">${p.totalStudents}</td>
                            <td style="border:1px solid #000; padding:8px;">₱${p.totalAmount.toFixed(2)}</td>
                            <td style="border:1px solid #000; padding:8px;">₱${p.amountPaid.toFixed(2)}</td>
                            <td style="border:1px solid #000; padding:8px;">${balance}</td>
                            <td style="border:1px solid #000; padding:8px; background:${remarksBg}; color:black; font-weight:bold;">${p.remarks}</td>
                        </tr>`;
                });
            });
            
            html += `
                    </tbody>
                    <tfoot>
                        <tr style="background:#f0f0f0; font-weight:bold;">
                            <td colspan="5" style="border:1px solid #000; padding:8px; text-align:right;">STRAND TOTALS:</td>
                            <td style="border:1px solid #000; padding:8px;">₱${strandTotalAmount.toFixed(2)}</td>
                            <td style="border:1px solid #000; padding:8px;">₱${strandTotalPaid.toFixed(2)}</td>
                            <td style="border:1px solid #000; padding:8px;">₱${strandTotalBalance.toFixed(2)}</td>
                            <td style="border:1px solid #000; padding:8px;"></td>
                        </tr>
                    </tfoot>
                </table>`;
        });
        
        const grandTotalAmount = filtered.reduce((sum, p) => sum + p.totalAmount, 0);
        const grandTotalPaid = filtered.reduce((sum, p) => sum + p.amountPaid, 0);
        const grandTotalBalance = filtered.reduce((sum, p) => sum + p.balance, 0);
        const fullyPaidCount = filtered.filter(p => p.remarks === 'FULLY PAID').length;
        const balanceCount = filtered.filter(p => p.remarks === 'BALANCE').length;
        
        html += `
            <div style="margin-top:20px; background:#f0f0f0; padding:15px; border:1px solid #000;">
                <h3 style="margin-top:0;">GRAND TOTALS</h3>
                <table style="width:100%;">
                    <tr>
                        <td><strong>Total Amount:</strong> ₱${grandTotalAmount.toFixed(2)}</td>
                        <td><strong>Total Paid:</strong> ₱${grandTotalPaid.toFixed(2)}</td>
                        <td><strong>Total Balance:</strong> ₱${grandTotalBalance.toFixed(2)}</td>
                    </tr>
                    <tr>
                        <td><strong>Fully Paid:</strong> ${fullyPaidCount}</td>
                        <td><strong>With Balance:</strong> ${balanceCount}</td>
                        <td><strong>Total Records:</strong> ${filtered.length}</td>
                    </tr>
                </table>
            </div>`;
    }

    html += `
        <div style="margin-top:30px; text-align:right; border-top:1px solid #000; padding-top:10px;">
            <p>Report Generated: ${new Date().toLocaleString()}</p>
            <p>Prepared by: ACT Student Leader Society</p>
        </div>`;

    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
        <html>
            <head>
                <title>${mode.toUpperCase()} Report - ${displayMonth} ${displayYear}</title>
                <style>
                    body { font-family: Arial; padding: 20px; }
                    table { border-collapse: collapse; width: 100%; }
                    th, td { border: 1px solid #000; padding: 8px; text-align: left; }
                    th { background: #f0f0f0; }
                </style>
            </head>
            <body>${html}</body>
        </html>
    `);
    printWindow.document.close();
    printWindow.print();
};

// --- STUDENT VIEW ---
window.loadStudentView = () => {
    const tbody = document.getElementById("studentTableBody");
    const role = localStorage.getItem("userRole");
    const sectionNameSpan = document.getElementById("sectionName");
    
    if(!tbody) return;
    
    if (sectionNameSpan) sectionNameSpan.textContent = role;

    const search = (document.getElementById("studentSearch")?.value || "").toUpperCase();
    const dF = document.getElementById("studentDateFilter")?.value || "";
    tbody.innerHTML = ""; 
    
    const sectionPayments = payments.filter(p => p.section === role);
    
    let totalCollected = 0;
    let totalBalance = 0;
    sectionPayments.forEach(p => {
        totalCollected += p.amountPaid;
        totalBalance += p.balance;
    });

    const filteredPayments = sectionPayments.filter(p => 
        (!search || p.name.toUpperCase().includes(search) || (p.eventType && p.eventType.toUpperCase().includes(search))) &&
        (!dF || p.datePaid === dF)
    );

    filteredPayments.forEach(p => {
        tbody.innerHTML += `<tr>
            <td>${p.datePaid}</td>
            <td>${p.name}</td>
            <td>${p.eventType || '—'}</td>
            <td>₱${p.amountPaid.toFixed(2)}</td>
            <td><span class="badge ${p.remarks === 'FULLY PAID' ? 'badge-success' : 'badge-warning'}">${p.remarks}</span></td>
        </tr>`;
    });
    
    document.getElementById("totalVal").textContent = "₱" + totalCollected.toFixed(2);
    document.getElementById("countVal").textContent = sectionPayments.length;
    document.getElementById("balanceVal").textContent = "₱" + totalBalance.toFixed(2);
};

// --- LOAD ADMIN PAYMENTS (Tab 1) ---
function loadAdminPayments() {
    const container = document.getElementById("adminPaymentsGrid");
    if (!container) return;
    
    const role = localStorage.getItem("userRole");
    const searchTerm = (document.getElementById("adminPaymentSearch")?.value || "").toLowerCase();
    
    const sectionPayments = payments.filter(p => p.section === role);
    
    let filtered = sectionPayments;
    if (searchTerm) {
        filtered = sectionPayments.filter(p => 
            p.name.toLowerCase().includes(searchTerm) || 
            (p.eventType && p.eventType.toLowerCase().includes(searchTerm)) ||
            p.datePaid.includes(searchTerm)
        );
    }
    
    if (filtered.length === 0) {
        container.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:60px; color:#000000;">No payments found</div>';
        return;
    }
    
    let html = '';
    filtered.sort((a, b) => b.datePaid.localeCompare(a.datePaid)).forEach(p => {
        const statusClass = p.remarks === 'FULLY PAID' ? 'status-paid' : 'status-balance';
        const statusText = p.remarks === 'FULLY PAID' ? 'Fully Paid' : 'Balance';
        
        html += `
            <div class="payment-card">
                <div class="card-header">
                    <span class="card-name">${p.name}</span>
                    <span class="card-date">${p.datePaid}</span>
                </div>
                <div class="card-detail">
                    <span>Event:</span>
                    <span>${p.eventType || 'Contribution'}</span>
                </div>
                <div class="card-detail">
                    <span>Amount Paid:</span>
                    <span>₱${p.amountPaid.toFixed(2)}</span>
                </div>
                <div class="card-detail">
                    <span>Required:</span>
                    <span>₱${p.totalAmount.toFixed(2)}</span>
                </div>
                <div>
                    <span class="card-status ${statusClass}">${statusText}</span>
                </div>
            </div>
        `;
    });
    
    container.innerHTML = html;
}

// --- SEARCH ADMIN PAYMENTS ---
window.searchAdminPayments = () => {
    loadAdminPayments();
};

// ============================================
// STUDENT RECORDS - FIREBASE FUNCTIONS (REAL-TIME)
// ============================================

const studentRecordsRef = ref(db, 'student_records');

// --- ADD STUDENT ENTRY (Tab 2) ---
window.addStudentEntry = async () => {
    const name = document.getElementById("studentName")?.value.trim();
    const eventType = document.getElementById("studentEvent")?.value.trim();
    const amount = parseFloat(document.getElementById("studentAmount")?.value);
    const date = document.getElementById("studentDate")?.value || new Date().toISOString().split('T')[0];
    const role = localStorage.getItem("userRole");
    
    if (!name || isNaN(amount) || amount <= 0) {
        alert("Please enter valid name and amount");
        return;
    }
    
    try {
        await push(studentRecordsRef, {
            name: name,
            eventType: eventType || "Student Payment",
            amount: amount,
            date: date,
            section: role,
            timestamp: Date.now()
        });
        
        document.getElementById("studentName").value = "";
        document.getElementById("studentEvent").value = "";
        document.getElementById("studentAmount").value = "";
        document.getElementById("studentDate").value = "";
        
        alert("Student record saved");
    } catch (error) {
        console.error("Error saving:", error);
        alert("Error saving record");
    }
};

// --- SETUP REAL-TIME LISTENER FOR STUDENT RECORDS ---
function setupStudentRecordsListener() {
    const container = document.getElementById("studentEntriesList");
    if (!container) return;
    
    const role = localStorage.getItem("userRole");
    
    // Remove previous listener if exists
    if (studentRecordsListener) {
        off(studentRecordsListener);
    }
    
    // Set up real-time listener
    studentRecordsListener = onValue(studentRecordsRef, (snapshot) => {
        const data = snapshot.val();
        let records = [];
        
        if (data) {
            records = Object.keys(data).map(key => ({
                firebaseKey: key,
                ...data[key]
            }));
        }
        
        // Filter by current section
        let sectionEntries = records.filter(r => r.section === role);
        
        // Get current search term
        const searchTerm = (document.getElementById("studentEntrySearch")?.value || "").toLowerCase();
        
        // Apply search filter
        if (searchTerm) {
            sectionEntries = sectionEntries.filter(r => 
                r.name.toLowerCase().includes(searchTerm) || 
                (r.eventType && r.eventType.toLowerCase().includes(searchTerm))
            );
        }
        
        // Sort by newest first
        sectionEntries.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        
        // Display records
        if (sectionEntries.length === 0) {
            container.innerHTML = '<div style="text-align:center; padding:40px; color:#000000;">No student records found</div>';
            return;
        }
        
        let html = '';
        sectionEntries.forEach(r => {
            html += `
                <div class="entry-item">
                    <div class="entry-info">
                        <h4>${r.name}</h4>
                        <p>${r.eventType} · ${r.date} · ₱${r.amount.toFixed(2)}</p>
                    </div>
                    <div>
                        <button onclick="window.editStudentEntry('${r.firebaseKey}')" class="btn-edit">Edit</button>
                        <button onclick="window.deleteStudentEntry('${r.firebaseKey}')" class="btn-delete">Delete</button>
                    </div>
                </div>
            `;
        });
        
        container.innerHTML = html;
    });
}

// --- LOAD STUDENT ENTRIES (now just sets up listener) ---
window.loadStudentEntries = () => {
    setupStudentRecordsListener();
};

// --- SEARCH STUDENT ENTRIES (with real-time update) ---
window.searchStudentEntries = () => {
    // Re-setup listener to refresh with new search term
    setupStudentRecordsListener();
};

// --- EDIT STUDENT ENTRY ---
window.editStudentEntry = async (key) => {
    try {
        const snapshot = await get(ref(db, `student_records/${key}`));
        const entry = snapshot.val();
        
        if (!entry) {
            alert("Record not found");
            return;
        }
        
        const newName = prompt("Edit name:", entry.name);
        if (!newName) return;
        
        const newAmount = parseFloat(prompt("Edit amount:", entry.amount));
        if (isNaN(newAmount)) return;
        
        const newEvent = prompt("Edit event type:", entry.eventType);
        
        await update(ref(db, `student_records/${key}`), { 
            name: newName, 
            amount: newAmount,
            eventType: newEvent || entry.eventType
        });
        
        // Real-time update will handle the refresh
    } catch (error) {
        console.error("Error editing:", error);
        alert("Error editing record");
    }
};

// --- DELETE STUDENT ENTRY ---
window.deleteStudentEntry = async (key) => {
    if (!confirm("Delete this record?")) return;
    
    try {
        await remove(ref(db, `student_records/${key}`));
        // Real-time update will handle the refresh
    } catch (error) {
        console.error("Error deleting:", error);
        alert("Error deleting record");
    }
};

// --- HELPER FUNCTIONS ---
window.updateSections = () => {
    const strand = document.getElementById("strand").value;
    const sectionSelect = document.getElementById("section");
    sectionSelect.innerHTML = '<option value="">Select Section</option>';
    if (strandMapping[strand]) {
        strandMapping[strand].forEach(sec => {
            let opt = document.createElement("option");
            opt.value = sec; opt.textContent = sec;
            sectionSelect.appendChild(opt);
        });
    }
};

window.editRecord = (key) => {
    const p = payments.find(x => x.firebaseKey === key);
    if (!p) return;
    document.getElementById("studentID").value = p.studentID;
    document.getElementById("name").value = p.name;
    document.getElementById("strand").value = p.strand;
    window.updateSections();
    setTimeout(() => document.getElementById("section").value = p.section, 100);
    document.getElementById("eventType").value = p.eventType || '';
    document.getElementById("contribution").value = p.contribution;
    document.getElementById("totalStudents").value = p.totalStudents;
    document.getElementById("amountPaid").value = p.amountPaid;
    document.getElementById("paymentDate").value = p.datePaid;
    editingKey = key;
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteRecord = async (k) => { 
    if(confirm("Delete this record?")) await remove(ref(db, 'payments/'+k)); 
};

window.resetAdminFilter = () => { 
    document.getElementById("adminDateFilter").value = ""; 
    document.getElementById("adminSearch").value = ""; 
    window.loadAdmin(); 
};

window.resetStudentFilter = () => { 
    document.getElementById("studentDateFilter").value = ""; 
    document.getElementById("studentSearch").value = ""; 
    window.loadStudentView(); 
};

window.resetStatusFilter = () => { 
    document.getElementById("statusDateFilter").value = ""; 
    window.loadAdmin(); 
};