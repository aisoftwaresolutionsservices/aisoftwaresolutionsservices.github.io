/* Manga Office — DEMO MODE (open the page with ?demo=1). Made-up records kept only in this
   browser; nothing reaches the office sheet. Any 4-digit PIN signs in (try 1234). */
(function () {
  const d = (y, m, dd) => y + '-' + String(m).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
  const now = new Date(), soon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 25);
  const iso = x => d(x.getFullYear(), x.getMonth() + 1, x.getDate());
  const startSoon = new Date(soon.getFullYear() - 1, soon.getMonth(), soon.getDate());
  const P = (id, type, st, pur, loc, lga, size, price, photo, title, owner) => ({ PropertyID: id, PropertyType: type, Status: st, ListingPurpose: pur,
    Location: loc, LGA_State: lga + ', Kano', SizeOrRooms: size, OwnerID: owner || '', AcquisitionSource: 'Direct Listing', Price: price,
    Photos: 'https://manga-property-website.aisoftwaressolutions.workers.dev/img/photos/' + photo + '.jpg', DateListed: '2026-12-13',
    LastUpdated: '2026-12-13 07:20', AgentInCharge: 'a1b2c3d4', Notes: '', State: 'Kano', LGA: lga, ShowOnWebsite: true, Title: title,
    Description: '', PriceOnRequest: false, Featured: false });
  const db = {
    Properties: [
      P('P-DEMO0001', 'House', 'Available', 'For Rent', 'Tarauni', 'Tarauni', '3 bedrooms', 1200000, 'brown-bungalow', 'Three-bedroom bungalow', 'O-DEMO0001'),
      P('P-DEMO0002', 'House', 'Available', 'For Rent', 'Hotoro', 'Nasarawa', '3 bedrooms', 1500000, 'courtyard-bungalow', 'Bungalow with paved courtyard', 'O-DEMO0002'),
      P('P-DEMO0003', 'House', 'Available', 'For Sale', 'Sharada Phase 2', 'Kano Municipal', '4 bedrooms', 85000000, 'three-storey-front', 'Four-bedroom storey building', 'O-DEMO0001'),
      P('P-DEMO0004', 'Flat', 'Rented', 'For Rent', 'Unguwar Wambai', 'Gwale', '2 bedrooms', 650000, 'room-marble', 'Two-bedroom flat', 'O-DEMO0002'),
      P('P-DEMO0005', 'Shop', 'Rented', 'For Rent', 'Zoo Road', 'Tarauni', '1 shop', 450000, 'fence-pillars', 'Shop on Zoo Road', 'O-DEMO0001')
    ],
    Owners: [
      { OwnerID: 'O-DEMO0001', FullName: 'Alhaji Musa Bello (sample)', Phone: '08030000001', Address: 'No. 12, Sample Street, Gwale', IDDocument: '', Photo: '', IsRepresentative: false },
      { OwnerID: 'O-DEMO0002', FullName: 'Hajiya Amina Sani (sample)', Phone: '08030000002', Address: 'No. 4, Sample Road, Nasarawa', IDDocument: '', Photo: '', IsRepresentative: true }
    ],
    Staff: [
      { StaffID: 'a1b2c3d4', FullName: 'Sample Agent', Phone: '08030000010', Email: 'agent@example.com', Role: 'Agent', Active: true },
      { StaffID: 'e5f6a7b8', FullName: 'Sample Manager', Phone: '08030000011', Email: 'manager@example.com', Role: 'Manager', Active: true }
    ],
    Tenants: [
      { TenantID: 'T-DEMO0001', FullName: 'Isah Musa (sample)', Phone: '08030000020', PreviousAddress: 'Block G2, Sample Estate', IDDocument: '', Photo: '', PropertyID: 'P-DEMO0004', LeaseStartDate: iso(startSoon), LeaseEndDate: iso(soon) },
      { TenantID: 'T-DEMO0002', FullName: 'Umar Yasir (sample)', Phone: '08030000021', PreviousAddress: 'Kofar Ruwa', IDDocument: '', Photo: '', PropertyID: 'P-DEMO0005', LeaseStartDate: '2026-06-01', LeaseEndDate: '2027-06-01' }
    ],
    Witnesses: [
      { WitnessID: 'W-DEMO0001', FullName: 'Kabiru Ibrahim (sample)', Phone: '08030000030', Photo: '' },
      { WitnessID: 'W-DEMO0002', FullName: 'Sani Lawan (sample)', Phone: '08030000031', Photo: '' }
    ],
    RentalAgreements: [
      { AgreementID: 'RA-DEMO0001', PropertyID: 'P-DEMO0004', TenantID: 'T-DEMO0001', OwnerID: 'O-DEMO0002', TenantWitnessID: 'W-DEMO0001', LandlordWitnessID: 'W-DEMO0002',
        RentAmount: 650000, AgencyFee: 65000, DocumentationFee: 5000, PaymentSchedule: 'Annual', AgreementDate: iso(startSoon), StartDate: iso(startSoon), TermMonths: 12,
        EndDate: iso(soon), TotalDue: 720000, AmountPaid: 720000, Balance: 0, SignedStatus: 'Signed', GeneratedPDF: '' },
      { AgreementID: 'RA-DEMO0002', PropertyID: 'P-DEMO0005', TenantID: 'T-DEMO0002', OwnerID: 'O-DEMO0001', TenantWitnessID: 'W-DEMO0002', LandlordWitnessID: 'W-DEMO0001',
        RentAmount: 450000, AgencyFee: 45000, DocumentationFee: 5000, PaymentSchedule: 'Bi-Annual', AgreementDate: '2026-06-01', StartDate: '2026-06-01', TermMonths: 12,
        EndDate: '2027-06-01', TotalDue: 500000, AmountPaid: 250000, Balance: 250000, SignedStatus: 'Signed', GeneratedPDF: '' }
    ]
  };
  const lga = [['1', 'Kano', 'Dala'], ['2', 'Kano', 'Fagge'], ['3', 'Kano', 'Gwale'], ['4', 'Kano', 'Kano Municipal'], ['5', 'Kano', 'Kumbotso'],
    ['6', 'Kano', 'Nasarawa'], ['7', 'Kano', 'Tarauni'], ['8', 'Kano', 'Ungogo'], ['9', 'Jigawa', 'Dutse'], ['10', 'Kaduna', 'Kaduna North']];
  const keys = { Properties: 'PropertyID', Owners: 'OwnerID', Staff: 'StaffID', Tenants: 'TenantID', Witnesses: 'WitnessID', RentalAgreements: 'AgreementID' };
  const pull = () => ({ ok: true, me: { id: 'USR-DEMO', name: 'Demo user', role: 'MD' }, time: new Date().toISOString(),
    tables: JSON.parse(JSON.stringify(db)), lga: lga.slice(),
    enquiries: [{ id: 'ENQ-0001', date: '27 Dec 2026', name: 'Sample caller', phone: '08030000040', message: 'Is the Tarauni bungalow still available?', interest: 'Rent', status: 'New' }],
    settings: { AgencyFeePct: 10, DocumentationFee: 5000, CurrencySymbol: '₦', ShortName: 'Manga Property Agents', ExpiryAlertDays: 60 } });
  const addM = (s, n) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return ''; const x = new Date(+m[1], +m[2] - 1 + Number(n), +m[3]); return iso(x); };
  window.MANGA_DEMO = async function (b) {
    await new Promise(r => setTimeout(r, 300));
    if (b.action === 'login') return /^\d{4,6}$/.test(b.pin || '') ? { ok: true, token: 'demo', user: { id: 'USR-DEMO', name: 'Demo user', role: 'MD' } } : { ok: false, error: 'Wrong PIN.' };
    if (b.action === 'photo') return { ok: false };
    if (b.action === 'pull') return pull();
    if (b.action === 'sync') {
      const results = b.ops.map(op => {
        if (op.table === 'StateLGA') { lga.push([String(lga.length + 1), op.row.State, op.row['Local Govt Area']]); return { opId: op.opId, ok: true }; }
        const list = db[op.table], k = keys[op.table];
        let r = list.find(x => x[k] === op.id); const isNew = !r;
        if (!r) { r = {}; r[k] = op.id; list.push(r); }
        Object.assign(r, op.row);
        if (op.table === 'RentalAgreements') {
          r.TotalDue = Number(r.RentAmount || 0) + Number(r.AgencyFee || 0) + Number(r.DocumentationFee || 0);
          if (isNew) { r.AmountPaid = 0; r.SignedStatus = r.SignedStatus || 'Draft'; const p = db.Properties.find(x => x.PropertyID === r.PropertyID); if (p) p.Status = 'Rented'; }
          r.Balance = r.TotalDue - Number(r.AmountPaid || 0); r.EndDate = addM(r.StartDate, r.TermMonths);
        }
        if (op.table === 'Properties') { r.LGA_State = [r.LGA, r.State].filter(Boolean).join(', '); r.LastUpdated = new Date().toISOString().slice(0, 16).replace('T', ' '); }
        return { opId: op.opId, ok: true, id: op.id };
      });
      return Object.assign(pull(), { results });
    }
    return { ok: false, error: 'Unknown request.' };
  };
})();
