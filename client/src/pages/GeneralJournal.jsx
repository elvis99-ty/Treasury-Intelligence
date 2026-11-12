import React, { useState } from "react";
import {
  Plus,
  Save,
  CheckCircle2,
  Play,
  Trash2,
  ChevronLeft
} from "lucide-react";

const GeneralJournal = ({ setActiveTab }) => {

  const journalRegistry = {
    BKR: "Bank Reconciliation Journal",
    MACJ: "Managment Account Correction Journal",
    ACRJ: "Accural Journal",
    CPV: "Chequq Payment Voucher",
    PCV : "Payment Cheque Voucher",
    FAJ: "Fixed Asset Journal",
    TXJ: "Tax & VAT Adjustment"
  };

  const [batches, setBatches] = useState([
    {
      id: "TI-R-000002",
      name: "BKR",
      description: "Bank Reconciliation Journal",
      posted: false,
      date: "14/03/2026",
      log: false,
      isNew: false
    },
    {
      id: "TI-R-000001",
      name: "ACRJ",
      description: "Automatic Accrual Reversal",
      posted: true,
      date: "12/03/2026",
      log: true,
      isNew: false
    }
  ]);

  const addBatch = () => {
    const next = (batches.length + 1).toString().padStart(6, "0");

    const newBatch = {
      id: `TI-R-${next}`,
      name: "",
      description: "",
      posted: false,
      date: "",
      log: false,
      isNew: true
    };

    setBatches([newBatch, ...batches]);
  };

  const updateName = (id, value) => {
    setBatches(
      batches.map((b) =>
        b.id === id
          ? {
              ...b,
              name: value,
              description: journalRegistry[value] || ""
            }
          : b
      )
    );
  };

  return (
    <div className="flex flex-col h-full">

      {/* COMMAND BAR (UNCHANGED) */}
      <div className="flex items-center gap-2 px-4 py-2 border-b bg-white sticky top-0 z-20">
        <button
          onClick={() => setActiveTab("Overview")}
          className="p-2 hover:bg-gray-100 rounded"
        >
          <ChevronLeft size={18} />
        </button>

        <ActionButton icon={<Save size={16} />} label="Save" />
        <ActionButton icon={<Plus size={16} />} label="New" onClick={addBatch} />
        <ActionButton icon={<Trash2 size={16} />} label="Delete" />
        <ActionButton icon={<CheckCircle2 size={16} />} label="Validate" />
        <ActionButton icon={<Play size={16} />} label="Post" />
      </div>

      {/* PAGE CONTENT */}
      <div className="p-6">

        <h2 className="text-lg font-semibold mb-4 text-gray-800">
          Standard view
        </h2>

        {/* GRID */}
        <div className="border border-gray-300 overflow-hidden bg-white">

          <table className="w-full border-collapse text-[12px]">

            {/* HEADER */}
            <thead className="bg-gray-100 text-gray-600">
              <tr className="border-b border-gray-300">

                <th className="w-8 border-r border-gray-300"></th>

                <th className="px-2 py-1 text-left border-r border-gray-300">
                  Journal batch number
                </th>

                <th className="px-2 py-1 text-left border-r border-gray-300">
                  Name
                </th>

                <th className="px-2 py-1 text-left border-r border-gray-300">
                  Description
                </th>

                <th className="px-2 py-1 text-center border-r border-gray-300">
                  Posted
                </th>

                <th className="px-2 py-1 text-left border-r border-gray-300">
                  Posted on
                </th>

                <th className="px-2 py-1 text-center">
                  Log
                </th>

              </tr>
            </thead>

            {/* BODY */}
            <tbody>

              {batches.map((batch) => (
                <tr
                  key={batch.id}
                  className="h-[28px] border-b border-gray-200 hover:bg-blue-50"
                >

                  <td className="border-r border-gray-200 text-center">
                    <input type="checkbox" />
                  </td>

                  {/* JOURNAL NUMBER */}
                  <td className="px-2 border-r border-gray-200 text-blue-600 cursor-pointer hover:underline font-mono">
                    {batch.id}
                  </td>

                  {/* NAME */}
                  <td className="px-2 border-r border-gray-200">

                    {batch.isNew ? (
                      <select
                        value={batch.name}
                        onChange={(e) =>
                          updateName(batch.id, e.target.value)
                        }
                        className="w-full bg-transparent outline-none"
                      >
                        <option value="">Choose...</option>

                        {Object.keys(journalRegistry).map((j) => (
                          <option key={j} value={j}>
                            {j}
                          </option>
                        ))}
                      </select>
                    ) : (
                      batch.name
                    )}

                  </td>

                  {/* DESCRIPTION */}
                  <td className="px-2 border-r border-gray-200">
                    {batch.description}
                  </td>

                  {/* POSTED */}
                  <td className="text-center border-r border-gray-200">
                    <input
                      type="checkbox"
                      checked={batch.posted}
                      readOnly
                    />
                  </td>

                  {/* DATE */}
                  <td className="px-2 border-r border-gray-200 text-gray-500">
                    {batch.posted ? batch.date : ""}
                  </td>

                  {/* LOG */}
                  <td className="text-center">
                    {batch.log ? "●" : ""}
                  </td>

                </tr>
              ))}

            </tbody>

          </table>

        </div>

      </div>
    </div>
  );
};

const ActionButton = ({ icon, label, onClick }) => (
  <button
    onClick={onClick}
    className="flex items-center gap-1 px-3 py-1 text-sm rounded hover:bg-gray-100"
  >
    {icon}
    {label}
  </button>
);

export default GeneralJournal;