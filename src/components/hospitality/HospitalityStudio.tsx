import React, { useEffect, useState } from 'react';
import { BedDouble, RefreshCw } from 'lucide-react';
import { formatIdrCompact, type SaasApiClient } from '../../services/saasApi';

export function HospitalityStudio({ api, tenantSlug }: { api: SaasApiClient; tenantSlug: string }) {
  const [rooms, setRooms] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [roomForm, setRoomForm] = useState({ roomNumber: '', roomType: 'Deluxe King', nightlyRateIdr: 750000, capacity: 2 });
  const [resForm, setResForm] = useState({ roomId: '', guestName: '', guestPhone: '', checkIn: '', checkOut: '' });

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.hospitalityOverview();
      setRooms(data.rooms || []);
      setReservations(data.reservations || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [tenantSlug]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900">Hospitality Extension</h1>
          <p className="text-sm text-zinc-500">Optional room inventory, housekeeping board, and guest reservation management.</p>
        </div>
        <button type="button" onClick={() => void load()} className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await api.createRoom(roomForm);
            setRoomForm({ roomNumber: '', roomType: 'Deluxe King', nightlyRateIdr: 750000, capacity: 2 });
            await load();
          }}
          className="koji-saas-card p-4 space-y-3 h-fit text-xs"
        >
          <h3 className="text-sm font-semibold text-zinc-900">Add Room</h3>
          <input required className="koji-saas-input" placeholder="Room # (e.g., 101)" value={roomForm.roomNumber} onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })} />
          <input required className="koji-saas-input" placeholder="Room type" value={roomForm.roomType} onChange={(e) => setRoomForm({ ...roomForm, roomType: e.target.value })} />
          <input type="number" required className="koji-saas-input" placeholder="Nightly rate (IDR)" value={roomForm.nightlyRateIdr} onChange={(e) => setRoomForm({ ...roomForm, nightlyRateIdr: Number(e.target.value) })} />
          <button type="submit" className="koji-saas-btn-primary w-full py-2">Add Room</button>
        </form>

        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {rooms.length === 0 ? (
            <div className="koji-saas-card p-8 col-span-full text-center text-xs text-zinc-400">
              <BedDouble className="w-7 h-7 mx-auto mb-2 opacity-40" />No rooms added yet.
            </div>
          ) : rooms.map((r) => (
            <div key={r.id} className="koji-saas-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-zinc-900">Room {r.room_number}</span>
                <span className={`koji-saas-badge ${r.status === 'available' ? 'bg-emerald-50 text-emerald-700' : r.status === 'occupied' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>{r.status}</span>
              </div>
              <div className="text-xs text-zinc-500">{r.room_type} · {formatIdrCompact(r.nightly_rate_idr)}/night</div>
              <select
                className="koji-saas-input text-xs py-1"
                value={r.status}
                onChange={async (e) => { await api.updateRoomStatus(r.id, e.target.value); await load(); }}
              >
                <option value="available">Available</option>
                <option value="occupied">Occupied</option>
                <option value="dirty">Dirty (Housekeeping)</option>
                <option value="maintenance">Maintenance</option>
              </select>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await api.createHospitalityReservation(resForm);
            setResForm({ roomId: '', guestName: '', guestPhone: '', checkIn: '', checkOut: '' });
            await load();
          }}
          className="koji-saas-card p-4 space-y-3 h-fit text-xs"
        >
          <h3 className="text-sm font-semibold text-zinc-900">New Room Reservation</h3>
          <select required className="koji-saas-input" value={resForm.roomId} onChange={(e) => setResForm({ ...resForm, roomId: e.target.value })}>
            <option value="">Select room...</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>Room {r.room_number} — {r.room_type}</option>)}
          </select>
          <input required className="koji-saas-input" placeholder="Guest name" value={resForm.guestName} onChange={(e) => setResForm({ ...resForm, guestName: e.target.value })} />
          <input className="koji-saas-input" placeholder="Guest phone" value={resForm.guestPhone} onChange={(e) => setResForm({ ...resForm, guestPhone: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <input required type="date" className="koji-saas-input" value={resForm.checkIn} onChange={(e) => setResForm({ ...resForm, checkIn: e.target.value })} />
            <input required type="date" className="koji-saas-input" value={resForm.checkOut} onChange={(e) => setResForm({ ...resForm, checkOut: e.target.value })} />
          </div>
          <button type="submit" className="koji-saas-btn-primary w-full py-2">Book Room</button>
        </form>

        <div className="koji-saas-card koji-table-wrap lg:col-span-2">
          <div className="px-4 py-3 border-b border-zinc-200 font-semibold text-sm">Reservations</div>
          <table className="koji-saas-table">
            <thead><tr><th>Room</th><th>Guest</th><th>Dates</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>
              {reservations.length === 0 ? <tr><td colSpan={5} className="text-center py-8 text-zinc-400">No reservations yet.</td></tr> : reservations.map((rv) => (
                <tr key={rv.id}>
                  <td className="font-semibold">#{rv.room_number}</td>
                  <td>{rv.guest_name}<div className="text-[11px] text-zinc-500">{rv.guest_phone}</div></td>
                  <td className="text-xs">{rv.check_in} → {rv.check_out}</td>
                  <td className="font-semibold">{formatIdrCompact(rv.total_idr)}</td>
                  <td><span className="koji-saas-badge bg-zinc-100 text-zinc-700">{rv.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
