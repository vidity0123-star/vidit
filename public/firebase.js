// 🔥 Firebase CDN
import "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js";
import "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js";
import "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js";
import "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions-compat.js";

// 🔥 CONFIG
const firebaseConfig = {
  apiKey: "AIzaSyC-tBEyZZ6eAQ7IgukFKNpdg4SIfYc1hOU",
  authDomain: "almighty-dce73.firebaseapp.com",
  projectId: "almighty-dce73",
  storageBucket: "almighty-dce73.firebasestorage.app",
  messagingSenderId: "934721971534",
  appId: "1:934721971534:web:5c00833712e7adba12ea1f"
};

firebase.initializeApp(firebaseConfig);

window.db        = firebase.firestore();
window.auth      = firebase.auth();
window.functions = firebase.functions(); // ✅ Functions instance

firebase.auth().onAuthStateChanged(function(user) {
  if (user) {
    document.getElementById("loginPage").style.display  = "none";
    document.getElementById("adminPanel").style.display = "flex";
    startClock();
    loadVendors();
    initLiveOrdersPage();
    showOrders();
  } else {
    document.getElementById("loginPage").style.display  = "flex";
    document.getElementById("adminPanel").style.display = "none";
  }
});

function initLiveOrdersPage() {
  const LIVE_STATUSES    = ["confirmed","processing","out for delivery","packed","driver assigned"];
  const PENDING_STATUSES = ["pending"];
  function isToday(ts) {
    if (!ts) return false;
    const d=ts.toDate?ts.toDate():new Date(ts); const now=new Date();
    return d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth()&&d.getDate()===now.getDate();
  }
  db.collection("orders").onSnapshot((snapshot) => {
    let totalToday=0,liveCount=0,pendingCount=0,processing=0,outCount=0;
    const tableRows=[];
    snapshot.forEach((doc) => {
      const o=doc.data(); const st=(o.status||"").toLowerCase();
      if(isToday(o.createdAt)) totalToday++;
      if(LIVE_STATUSES.some(s=>st.includes(s))) liveCount++;
      if(PENDING_STATUSES.some(s=>st.includes(s))) pendingCount++;
      if(st.includes("processing")) processing++;
      if(st.includes("out")) outCount++;
      tableRows.push({docId:doc.id,...o});
    });
    const el=(id)=>document.getElementById(id);
    if(el("stat_totalToday"))   el("stat_totalToday").innerText   = totalToday.toLocaleString("en-IN");
    if(el("stat_liveCount"))    el("stat_liveCount").innerText    = liveCount;
    if(el("stat_pendingCount")) el("stat_pendingCount").innerText = pendingCount;
    if(el("stat_liveSub"))      el("stat_liveSub").innerText      = processing+" Processing • "+outCount+" Out";
    if(window.setOrdersData) window.setOrdersData(tableRows);
  }, (err)=>{console.error("Orders listener error:",err);});
}

function getStatusBadge(status) {
  const s=(status||"").toLowerCase();
  if(s.includes("delivered")) return "<span class='bg-green-500 text-black text-xs font-semibold px-2 py-1 rounded'>Delivered</span>";
  if(s.includes("out"))       return "<span class='bg-blue-500 text-white text-xs font-semibold px-2 py-1 rounded'>Out for Delivery</span>";
  if(s.includes("packed"))    return "<span class='bg-teal-500 text-white text-xs font-semibold px-2 py-1 rounded'>Packed</span>";
  if(s.includes("confirmed")||s.includes("confirm")) return "<span class='bg-cyan-500 text-white text-xs font-semibold px-2 py-1 rounded'>Confirmed</span>";
  if(s.includes("processing"))return "<span class='bg-yellow-400 text-black text-xs font-semibold px-2 py-1 rounded'>Processing</span>";
  if(s.includes("cancel"))    return "<span class='bg-red-500 text-white text-xs font-semibold px-2 py-1 rounded'>Cancelled</span>";
  return "<span class='bg-gray-500 text-white text-xs font-semibold px-2 py-1 rounded'>Pending</span>";
}

window.renderOrdersTable = function(orders) {
  const tbody=document.getElementById("ordersTableBody");
  if(!tbody) return;
  if(orders.length===0){tbody.innerHTML="<tr><td colspan='7' class='p-4 text-gray-400 text-sm'>No orders found.</td></tr>";return;}
  orders.sort((a,b)=>{
    const aTime=a.createdAt?(a.createdAt.toDate?a.createdAt.toDate():new Date(a.createdAt)):new Date(0);
    const bTime=b.createdAt?(b.createdAt.toDate?b.createdAt.toDate():new Date(b.createdAt)):new Date(0);
    return bTime-aTime;
  });
  tbody.innerHTML=orders.map((o)=>{
    const orderId=o.orderId||o.docId||"-"; const customer=o.customerName||o.userName||o.userId||"-";
    const total=o.total||o.totalPrice||0; const vendor=o.vendorName||o.shopName||(o.vendorId?"Vendor #"+o.vendorId.slice(0,6):"-");
    const rider=o.driverName||o.driver||"(Pending)"; const status=o.status||"Pending";
    const isCancelled=status.toLowerCase().includes("cancel"); const isDelivered=status.toLowerCase().includes("delivered");
    return `<tr class="border-b border-slate-700 hover:bg-slate-700 text-sm">
      <td class="p-2 font-mono text-cyan-300 whitespace-nowrap">#${orderId}</td>
      <td class="p-2">${customer}</td>
      <td class="p-2 whitespace-nowrap">₹${total}</td>
      <td class="p-2 text-gray-300">${vendor}</td>
      <td class="p-2 text-gray-300">${rider}</td>
      <td class="p-2">${getStatusBadge(status)}</td>
      <td class="p-2">${isCancelled?`<span class="text-red-400 text-xs">Cancelled</span>`:isDelivered?`<span class="text-green-400 text-xs">Completed</span>`:`<button onclick="markOrderReady('${o.docId}')" class="bg-teal-500 hover:bg-teal-400 px-3 py-1 rounded text-xs font-semibold">Packed</button>`}</td>
    </tr>`;
  }).join("");
};

window.markOrderReady = async function(orderId) {
  if(!confirm("Mark this order as Packed?")) return;
  await db.collection("orders").doc(orderId).update({status:"Packed"});
};

function loadVendors() {
  const container=document.getElementById("vendorList");
  if(!container) return;
  db.collection("vendor_applications").onSnapshot((snapshot)=>{
    const apps=[];
    snapshot.forEach((doc)=>{apps.push({_docId:doc.id,...doc.data()});});
    if(window.setVendorAppsData) window.setVendorAppsData(apps);
  });
}

window.approve = async function(id) {
  const docRef=db.collection("vendor_applications").doc(id);
  const docSnap=await docRef.get(); if(!docSnap.exists) return;
  const data=docSnap.data();
  const vendorRef=db.collection("vendors").doc(id); const vendorSnap=await vendorRef.get();
  if(vendorSnap.exists){await docRef.update({status:"approved"});alert("Already Approved ⚠️ (status synced)");return;}
  await vendorRef.set({...data,status:"active",createdAt:new Date()});
  await docRef.update({status:"approved"}); alert("Vendor Approved ✅");
};

window.reject = function(id) { db.collection("vendor_applications").doc(id).update({status:"rejected"}); };

window.loadApprovedVendors = function() {
  const container=document.getElementById("approvedVendors");
  if(!container) return;
  db.collection("vendors").onSnapshot((snapshot)=>{
    container.innerHTML="";
    snapshot.forEach((doc)=>{
      const data=doc.data();
      const safeShopName=(data.shopName||"").replace(/'/g,"\\'").replace(/"/g,"&quot;");
      container.innerHTML+=`
        <div class="grid grid-cols-8 items-center bg-slate-900 p-3 rounded-lg hover:bg-slate-800">
          <div class="font-semibold">${data.shopName||"-"}</div>
          <div>${data.ownerName||"-"}</div>
          <div>${data.phone||"-"}</div>
          <div>${data.category||"-"}</div>
          <div>${data.status==="disabled"?`<span class="bg-red-500 px-2 py-1 rounded text-xs">Disabled</span>`:`<span class="bg-green-500 px-2 py-1 rounded text-xs">Active</span>`}</div>
          <div><button onclick="openVendorBankModal('${doc.id}','${safeShopName}')" class="bg-yellow-500 hover:bg-yellow-400 text-black text-xs font-semibold px-2 py-1 rounded">🏦 Bank</button></div>
          <div><button onclick="openFinancialsPage('${doc.id}','${safeShopName}')" class="bg-green-600 hover:bg-green-500 text-white text-xs font-semibold px-2 py-1 rounded">💹 Revenue</button></div>
          <div class="flex gap-2 flex-wrap">
            <button onclick="openVendorProducts('${doc.id}','${safeShopName}')" class="bg-blue-500 px-2 py-1 rounded text-xs">Products</button>
            <button onclick="editVendor('${doc.id}')" class="bg-yellow-500 px-2 py-1 rounded text-xs">Edit</button>
            ${data.status==="disabled"?`<button onclick="enableVendor('${doc.id}')" class="bg-green-500 px-2 py-1 rounded text-xs">Enable</button>`:`<button onclick="disableVendor('${doc.id}')" class="bg-red-500 px-2 py-1 rounded text-xs">Disable</button>`}
          </div>
        </div>`;
    });
  });
};

window.disableVendor = async(id)=>{
  if(!confirm("Disable this vendor?")) return;
  await db.collection("vendors").doc(id).update({status:"disabled"});
  await db.collection("vendor_applications").doc(id).update({status:"disabled"});
  alert("Vendor Disabled 🚫");
};

window.enableVendor = async(id)=>{
  if(!confirm("Enable this vendor?")) return;
  await db.collection("vendors").doc(id).update({status:"active"});
  await db.collection("vendor_applications").doc(id).update({status:"active"});
  alert("Vendor Enabled ✅");
};

window.openVendorProducts = function(vendorId,shopName) {
  document.getElementById("vendorsPage").style.display="none";
  document.getElementById("productsPage").style.display="block";
  document.getElementById("productTitle").innerText=shopName+" - Products";
  loadVendorProducts(vendorId);
};

function loadVendorProducts(vendorId) {
  const container=document.getElementById("productList");
  db.collection("products").where("vendorId","==",vendorId).onSnapshot((snapshot)=>{
    container.innerHTML="";
    if(snapshot.empty){container.innerHTML="<p class='text-gray-400 p-4'>No products found</p>";return;}
    let index=1;
    snapshot.forEach((doc)=>{
      const data=doc.data(); const imageUrl=data.images?.[0]||"https://via.placeholder.com/50";
      container.innerHTML+=`<div class="grid grid-cols-8 items-center bg-slate-900 p-3 rounded-lg">
        <div class="text-gray-400 text-xs">#P0${index++}</div>
        <div><img src="${imageUrl}" class="w-12 h-12 rounded object-cover"/></div>
        <div class="font-medium text-sm">${data.name||"-"}</div>
        <div class="text-sm">₹${data.price||"0"}</div>
        <div class="text-sm text-gray-300">${data.unit||"-"}</div>
        <div class="text-sm text-gray-300">${data.stock||"0"}</div>
        <div class="text-xs text-gray-400 truncate">${data.description||"-"}</div>
        <div class="flex gap-1 flex-wrap">
          <button onclick="editProduct('${doc.id}')" class="bg-yellow-500 px-2 py-1 rounded text-xs">Edit</button>
          ${data.status==="disabled"?`<button onclick="enableProduct('${doc.id}')" class="bg-green-500 px-2 py-1 rounded text-xs">Enable</button>`:`<button onclick="disableProduct('${doc.id}')" class="bg-red-500 px-2 py-1 rounded text-xs">Disable</button>`}
          <button onclick="deleteProduct('${doc.id}')" class="bg-red-600 px-2 py-1 rounded text-xs">Delete</button>
        </div></div>`;
    });
  });
}

window.editProduct = async(id)=>{
  const doc=await db.collection("products").doc(id).get(); const data=doc.data();
  const name=prompt("Product Name",data.name||""); if(!name) return;
  const price=prompt("Price (₹)",data.price||"0"); if(price===null) return;
  const unit=prompt("Unit",data.unit||""); if(unit===null) return;
  const stock=prompt("Stock",data.stock||"0"); if(stock===null) return;
  const description=prompt("Description",data.description||""); if(description===null) return;
  await db.collection("products").doc(id).update({name,price,unit,stock,description});
  alert("Product Updated ✅");
};
window.disableProduct = async(id)=>{await db.collection("products").doc(id).update({status:"disabled"});};
window.enableProduct  = async(id)=>{await db.collection("products").doc(id).update({status:"active"});};
window.deleteProduct  = async(id)=>{if(!confirm("Delete this product?")) return; await db.collection("products").doc(id).delete();};

window.editVendor = async function(id) {
  const docRef=db.collection("vendors").doc(id); const docSnap=await docRef.get();
  if(!docSnap.exists){alert("Vendor not found ❌");return;}
  const data=docSnap.data();
  const shopName=prompt("Shop Name",data.shopName||""); const ownerName=prompt("Owner Name",data.ownerName||"");
  const phone=prompt("Phone",data.phone||""); const category=prompt("Category",data.category||"");
  if(!shopName) return;
  await db.collection("vendors").doc(id).update({shopName,ownerName,phone,category});
  const productsSnapshot=await db.collection("products").where("vendorId","==",id).get();
  productsSnapshot.forEach(async(doc)=>{await db.collection("products").doc(doc.id).update({shopName});});
  alert("Vendor Updated ✅");
};


// ================================================================
// ✅ ADDED: Admin Payment Detail Fetch via Firebase Cloud Function
// Secret key NEVER in browser — all API calls go through Cloud Fn
// ================================================================

// ✅ Call Cloud Function (server-to-server — no CORS, no secret exposure)
window.adminFetchPaymentDetails = async function(orderId, paymentId) {
  if (!paymentId || paymentId==="-" || paymentId==="") {
    alert("No Payment ID found for this order.");
    return;
  }

  const btn = document.getElementById("paymentFetchBtn");
  const contentEl = document.getElementById("paymentDetailsContent");
  const loadingEl = document.getElementById("paymentDetailsLoading");

  if (btn) { btn.innerText="Fetching..."; btn.disabled=true; }
  if (loadingEl) loadingEl.style.display="block";
  if (contentEl) { contentEl.style.display="none"; contentEl.innerHTML=""; }

  try {
    // ✅ This calls YOUR Cloud Function — not Razorpay directly
    // Cloud Function handles auth with Razorpay using secret key on server
    const fetchPayment = window.functions.httpsCallable("fetchRazorpayPayment");
    const result = await fetchPayment({ paymentId, orderId });

    if (result.data && result.data.success) {
      renderPaymentDetailsInModal(result.data.data);
    } else {
      if (contentEl) contentEl.innerHTML="<p class='text-red-400 text-xs'>Unexpected response from server.</p>";
    }

  } catch (e) {
    console.error("Payment fetch error:", e);
    const msg = e?.message || "Unknown error";
    if (contentEl) {
      contentEl.innerHTML=`<div class="bg-red-900 border border-red-600 rounded-lg p-3">
        <p class="text-red-400 text-xs font-semibold">❌ Error fetching payment details</p>
        <p class="text-red-300 text-xs mt-1">${msg}</p>
      </div>`;
    }
  } finally {
    if (btn) { btn.innerText="🔄 Refresh"; btn.disabled=false; }
    if (loadingEl) loadingEl.style.display="none";
    if (contentEl) contentEl.style.display="block";
  }
};

// ✅ Load already-saved payment details from Firestore (no API call)
window.loadSavedPaymentDetails = async function(orderId, paymentId) {
  if (!paymentId || paymentId==="-") return;
  const contentEl = document.getElementById("paymentDetailsContent");
  const loadingEl = document.getElementById("paymentDetailsLoading");
  try {
    const snap = await db.collection("payments").doc(paymentId).get();
    if (snap.exists && snap.data()) {
      if (loadingEl) loadingEl.style.display="none";
      if (contentEl) { contentEl.style.display="block"; }
      renderPaymentDetailsInModal(snap.data());
    } else {
      // Not yet fetched — show prompt to fetch
      if (loadingEl) loadingEl.style.display="none";
      if (contentEl) {
        contentEl.style.display="block";
        contentEl.innerHTML=`<div class="bg-slate-700 border border-slate-600 rounded-lg p-4 text-center">
          <p class="text-gray-400 text-sm mb-2">Payment details not yet fetched.</p>
          <p class="text-gray-500 text-xs">Click "Fetch from Razorpay" to load full payment info.</p>
        </div>`;
      }
    }
  } catch(e) {
    console.error("Load saved payment error:", e);
    if (loadingEl) loadingEl.style.display="none";
  }
};

// ✅ Render payment info in modal — color-coded by method
function renderPaymentDetailsInModal(info) {
  const el = document.getElementById("paymentDetailsContent");
  if (!el) return;

  const method = info.method || "unknown";
  const methodIcon = method==="upi"?"📱":method==="card"?"💳":method==="netbanking"?"🏦":method==="wallet"?"👛":method==="emi"?"📅":"💰";
  const methodColor = method==="upi"?"bg-purple-600":method==="card"?"bg-blue-600":method==="netbanking"?"bg-teal-600":method==="wallet"?"bg-orange-500":method==="emi"?"bg-pink-600":"bg-slate-600";
  const methodBadge = `<span class="px-2 py-1 rounded text-xs font-bold ${methodColor} text-white">${methodIcon} ${method.toUpperCase()}</span>`;
  const capturedBadge = info.captured
    ? "<span class='bg-green-600 text-white px-2 py-1 rounded text-xs font-bold'>✅ CAPTURED</span>"
    : "<span class='bg-red-600 text-white px-2 py-1 rounded text-xs font-bold'>❌ NOT CAPTURED</span>";

  let methodSpecific = "";
  if (method==="upi") {
    methodSpecific=`<div class="grid grid-cols-2 gap-2 mt-2 bg-purple-900 bg-opacity-30 border border-purple-700 rounded-lg p-3">
      <p class="text-xs text-gray-400 font-semibold col-span-2">📱 UPI Details</p>
      <div><p class="text-xs text-gray-500">UPI ID</p><p class="text-xs text-white font-mono">${info.upiId||"-"}</p></div>
      <div><p class="text-xs text-gray-500">Transaction ID (RRN)</p><p class="text-xs text-white font-mono">${info.upiTransactionId||"-"}</p></div>
    </div>`;
  } else if (method==="card") {
    methodSpecific=`<div class="grid grid-cols-2 gap-2 mt-2 bg-blue-900 bg-opacity-30 border border-blue-700 rounded-lg p-3">
      <p class="text-xs text-gray-400 font-semibold col-span-2">💳 Card Details</p>
      <div><p class="text-xs text-gray-500">Card Holder</p><p class="text-xs text-white">${info.cardName||"-"}</p></div>
      <div><p class="text-xs text-gray-500">Last 4 Digits</p><p class="text-xs text-white font-mono">**** **** **** ${info.cardLast4||"****"}</p></div>
      <div><p class="text-xs text-gray-500">Network</p><p class="text-xs text-white">${info.cardNetwork||"-"}</p></div>
      <div><p class="text-xs text-gray-500">Issuer Bank</p><p class="text-xs text-white">${info.cardIssuer||"-"}</p></div>
      <div><p class="text-xs text-gray-500">Type</p><p class="text-xs text-white capitalize">${info.cardType||"-"} / ${info.cardSubType||"-"}</p></div>
      <div><p class="text-xs text-gray-500">International</p><p class="text-xs text-white">${info.cardInternational?"Yes":"No"}</p></div>
    </div>`;
  } else if (method==="netbanking") {
    methodSpecific=`<div class="grid grid-cols-2 gap-2 mt-2 bg-teal-900 bg-opacity-30 border border-teal-700 rounded-lg p-3">
      <p class="text-xs text-gray-400 font-semibold col-span-2">🏦 Net Banking Details</p>
      <div><p class="text-xs text-gray-500">Bank</p><p class="text-xs text-white">${info.bank||"-"}</p></div>
      <div><p class="text-xs text-gray-500">Bank Transaction ID</p><p class="text-xs text-white font-mono">${info.bankTransactionId||"-"}</p></div>
    </div>`;
  } else if (method==="wallet") {
    methodSpecific=`<div class="grid grid-cols-2 gap-2 mt-2 bg-orange-900 bg-opacity-30 border border-orange-700 rounded-lg p-3">
      <p class="text-xs text-gray-400 font-semibold col-span-2">👛 Wallet Details</p>
      <div><p class="text-xs text-gray-500">Wallet</p><p class="text-xs text-white capitalize">${info.wallet||"-"}</p></div>
      <div><p class="text-xs text-gray-500">Bank</p><p class="text-xs text-white">${info.bank||"-"}</p></div>
    </div>`;
  } else if (method==="emi") {
    methodSpecific=`<div class="grid grid-cols-2 gap-2 mt-2 bg-pink-900 bg-opacity-30 border border-pink-700 rounded-lg p-3">
      <p class="text-xs text-gray-400 font-semibold col-span-2">📅 EMI Details</p>
      <div><p class="text-xs text-gray-500">Bank</p><p class="text-xs text-white">${info.bank||"-"}</p></div>
      <div><p class="text-xs text-gray-500">Duration</p><p class="text-xs text-white">${info.emiDuration||"-"} months</p></div>
      <div><p class="text-xs text-gray-500">Rate</p><p class="text-xs text-white">${info.emiRate||"-"}%</p></div>
    </div>`;
  }

  el.innerHTML=`<div class="space-y-3">
    <div class="flex gap-2 flex-wrap items-center">
      ${methodBadge}
      ${capturedBadge}
      ${info.international?`<span class='bg-yellow-600 text-white px-2 py-1 rounded text-xs'>🌍 International</span>`:""}
    </div>
    <div class="grid grid-cols-2 gap-2">
      <div><p class="text-xs text-gray-500">Payment ID</p><p class="text-xs text-cyan-400 font-mono">${info.paymentId||"-"}</p></div>
      <div><p class="text-xs text-gray-500">Razorpay Order ID</p><p class="text-xs text-white font-mono">${info.razorpayOrderId||"-"}</p></div>
      <div><p class="text-xs text-gray-500">Amount</p><p class="text-xs text-green-400 font-bold">₹${(info.amountRupees||0).toFixed?info.amountRupees.toFixed(2):info.amountRupees||"-"}</p></div>
      <div><p class="text-xs text-gray-500">Razorpay Fee</p><p class="text-xs text-white">₹${((info.razorpayFeePaise||0)/100).toFixed(2)}</p></div>
      <div><p class="text-xs text-gray-500">Customer Email</p><p class="text-xs text-white">${info.email||"-"}</p></div>
      <div><p class="text-xs text-gray-500">Customer Phone</p><p class="text-xs text-white">${info.contact||"-"}</p></div>
    </div>
    ${methodSpecific}
    <div class="bg-slate-700 border border-slate-600 rounded-lg p-3 mt-2">
      <p class="text-xs text-yellow-400 font-semibold mb-1">📋 Refund Info</p>
      <p class="text-xs text-gray-300">Use Payment ID <span class="text-cyan-400 font-mono">${info.paymentId}</span> on Razorpay Dashboard to initiate refund.</p>
      <p class="text-xs text-gray-400 mt-1">All data saved in <code class="text-green-400">payments/${info.paymentId}</code> collection.</p>
    </div>
    ${info.fetchedAt?`<p class="text-xs text-gray-600 text-right">Last fetched: ${info.fetchedAt?.toDate?info.fetchedAt.toDate().toLocaleString("en-IN"):new Date(info.fetchedAt).toLocaleString("en-IN")}</p>`:""}
  </div>`;
}