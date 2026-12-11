//src/pages/items/additems.tsx(without theme)
import React, { useEffect, useState, useRef, useCallback } from "react";
import { FaEye, FaEdit, FaTrash, FaSearch, FaSync, FaBarcode, FaCamera } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import api from "../../api/api";
import { toast } from "react-toastify";
import { useAuthStore } from "../../store/authStore";
import { usePermission } from "../../hooks/usePermissions";
import Pagination from "../../components/common/pagination";
import { isNativeApp, scanBarcodeWithCamera } from "../../utils/cameraBarcodeScanner";

/* ------------------ Branch variant mapping ------------------ */
export const VARIANT_BY_BRANCH: Record<string, string[]> = {
  fashion: ["size", "color"],
  electronics: ["size", "color", "srno", "warrantydate"],
  mart: ["size"],
};

const COMMON_VARIANT_COLUMNS = [
  "purchasePrice",
  "salesPrice",
  "mrp",
  "barcode",
  "location",
  "current_stock",
  "netValue",
];

/* ------------------ Types ------------------ */
interface Item {
  id: number;
  entry_type: string;
  itemName: string;
  brand?: { id: number; name: string } | null;
  category?: { id: number; name: string } | null;
  subCategory?: { id: number; name: string } | null;
  subsubCategory?: { id: number; name: string } | null;
  group?: { id: number; name: string } | null;
  unit?: { id: number; name: string; symbol: string } | null;
  hsnCode?: string;
  taxSlab?: string;
  created_by_superadmin?: boolean;
  created_by_name?: string;
}

interface Variant {
  [key: string]: string | number | undefined;
}

interface FilterOption {
  id: number;
  name: string;
}

interface FilterOptions {
  categories: FilterOption[];
  brands: FilterOption[];
  groups: FilterOption[];
  entry_types: { value: string; label: string }[];
}

// Debounce utility function
const useDebounce = <T,>(value: T, delay: number): T => {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
};

/* ------------------ Main Component ------------------ */
const AddItems: React.FC = () => {
  const navigate = useNavigate();
  const { canAdd, canEdit, canDelete } = usePermission("/AddItems");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const barcodeInputRef = useRef<HTMLInputElement>(null); // barcode scanner input
  const requestIdRef = useRef(0); // purane (late aaye) response ko ignore karne ke liye
  const refocusBarcodeRef = useRef(false); // fetch ke baad barcode input me cursor wapas lana hai ya nahi
  const { user } = useAuthStore();
  const isSuperAdmin = user?.role === "superadmin";

  const [items, setItems] = useState<Item[]>([]);
  const [filteredItems, setFilteredItems] = useState<Item[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [selectedItem, setSelectedItem] = useState<number | null>(null);
  const [priceHistory, setPriceHistory] = useState<any[] | null>(null);
  const [priceHistoryVariantLabel, setPriceHistoryVariantLabel] = useState<string>("");
  const [loadingPriceHistory, setLoadingPriceHistory] = useState(false);
  const [branchType, setBranchType] = useState<string | null>(null);
  const [branchFields, setBranchFields] = useState<string[]>([]);

  // initialLoading: sirf pehli baar page ka full spinner. Uske baad kabhi page unmount nahi hoga
  // (isse barcode input ka cursor/focus kabhi nahi jayega)
  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const isSearching = loading && !initialLoading;

  /* -------- Search and Filters -------- */
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [brandFilter, setBrandFilter] = useState<string>("All");
  const [groupFilter, setGroupFilter] = useState<string>("All");
  const [entryTypeFilter, setEntryTypeFilter] = useState<string>("All");

  // Barcode scanner / manual barcode search
  const [barcodeInput, setBarcodeInput] = useState<string>(""); // input box me jo dikh raha hai
  const [appliedBarcode, setAppliedBarcode] = useState<string>(""); // jo actually search me lag raha hai (Enter ke baad)

  const [cameraScanning, setCameraScanning] = useState(false);

  // Tab state
  const [activeTab, setActiveTab] = useState<string>("all");

  // Tab definitions
  const tabs = isSuperAdmin
    ? [
        { key: "all", label: "All Items" },
        { key: "company", label: "Company Items" },
        { key: "manual", label: "Manual Items" },
      ]
    : [
        { key: "all", label: "All Items" },
        { key: "superadmin_items", label: "Main Branch Items" },
        { key: "my_items", label: "My Items" },
      ];

  // Debounce search term with 500ms delay
  const debouncedSearchTerm = useDebounce(searchTerm, 500);

  /* -------- Filter Options -------- */
  const [filterOptions, setFilterOptions] = useState<FilterOptions>({
    categories: [],
    brands: [],
    groups: [],
    entry_types: [],
  });

  /* -------- Pagination -------- */
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  /* ------------------ Fetch Branch Type ------------------ */
  useEffect(() => {
    const fetchBranchType = async () => {
      try {
        const res = await api.get("user-branch/", {
          headers: { Authorization: `Bearer ${sessionStorage.getItem("token")}` },
        });
        const type = res.data.branch_type?.toLowerCase();
        setBranchType(type);
        setBranchFields(VARIANT_BY_BRANCH[type] || []);
      } catch (err) {
        console.error("Branch fetch failed", err);
      }
    };
    fetchBranchType();
  }, []);

  /* ------------------ Fetch Filter Options ------------------ */
  const fetchFilterOptions = async () => {
    try {
      const token = sessionStorage.getItem("token");
      const res = await api.get("items/filter-options/", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.data.success) {
        setFilterOptions({
          categories: res.data.categories || [],
          brands: res.data.brands || [],
          groups: res.data.groups || [],
          entry_types: res.data.entry_types || [],
        });
      }
    } catch (err) {
      console.error("Failed to fetch filter options:", err);
    }
  };

  /* ------------------ Fetch Items WITH PAGINATION ------------------ */
  const fetchItems = useCallback(
    async (page = 1, search = "") => {
      const reqId = ++requestIdRef.current;
      setLoading(true);
      try {
        const token = sessionStorage.getItem("token");

        // Build query params
        const params = new URLSearchParams();
        params.append("page", page.toString());
        params.append("page_size", pageSize.toString());
        params.append("tab", activeTab);
        params.append("lite", "1"); // halka response: list page ko variants / heavy fields nahi chahiye

        if (search) params.append("search", search);
        if (appliedBarcode) params.append("barcode", appliedBarcode); // barcode filter
        if (categoryFilter !== "All") params.append("category", categoryFilter);
        if (brandFilter !== "All") params.append("brand", brandFilter);
        if (groupFilter !== "All") params.append("group", groupFilter);
        if (entryTypeFilter !== "All") params.append("entry_type", entryTypeFilter);

        const response = await api.get(`items/?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        // Is beech naya request chala gaya ho to ye purana response ignore karo
        if (reqId !== requestIdRef.current) return;

        if (response.data.results) {
          setItems(response.data.results.items || []);
          setFilteredItems(response.data.results.items || []);
          setTotalItems(response.data.count || 0);
          setTotalPages(Math.ceil(response.data.count / pageSize));
        } else if (response.data.items) {
          setItems(response.data.items);
          setFilteredItems(response.data.items);
          setTotalItems(response.data.items.length);
          setTotalPages(1);
        }
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        console.error("Failed to fetch items:", err);
        toast.error("Failed to fetch items");
        setItems([]);
        setFilteredItems([]);
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
          setRefreshing(false);
          setInitialLoading(false);
          // Barcode search ke baad cursor wapas barcode input me, taki agla scan seedha ho
// fetchItems ke finally me
if (refocusBarcodeRef.current) {
  refocusBarcodeRef.current = false;
  if (!isNativeApp()) {
    setTimeout(() => {
      barcodeInputRef.current?.focus();
      barcodeInputRef.current?.select();
    }, 50);
  }
}
        }
      }
    },
    [pageSize, categoryFilter, brandFilter, groupFilter, entryTypeFilter, activeTab, appliedBarcode]
  );
  // Filter options items table ke baad load hon, taaki pehli request ko poori speed mile
  useEffect(() => {
    if (!initialLoading) {
      fetchFilterOptions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLoading]);

  // Ek hi effect: page / search / tab / filters / barcode me se kuch bhi badle to fetch
  // (fetchItems apni dependencies badalne par khud naya ban jata hai)
  useEffect(() => {
    fetchItems(currentPage, debouncedSearchTerm);
  }, [fetchItems, currentPage, debouncedSearchTerm]);

  // Page pehli baar load hote hi barcode input me cursor (scanner ready)
// Page load wala effect
useEffect(() => {
  if (!initialLoading && !isNativeApp()) {
    barcodeInputRef.current?.focus();
  }
}, [initialLoading]);

  const canEditDelete = (item: Item) => {
    if (isSuperAdmin) return true;
    return !item.created_by_superadmin;
  };

  /* ------------------ Fetch Variants ------------------ */
  const handleViewVariants = async (itemId: number) => {
    try {
      const res = await api.get(`items-variantes/?item=${itemId}`, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem("token")}` },
      });
      setVariants(Array.isArray(res.data.variants) ? res.data.variants : []);
      setSelectedItem(itemId);
    } catch (err) {
      console.error("Failed to fetch variants:", err);
      toast.error("Failed to fetch variants");
    }
  };

  /* ------------------ Fetch Purchase Price History ------------------ */
  const handleViewPriceHistory = async (variantId: number, label: string) => {
    setLoadingPriceHistory(true);
    setPriceHistoryVariantLabel(label);
    setPriceHistory([]);
    try {
      const res = await api.get(`items-variant-price-history/?variant=${variantId}`, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem("token")}` },
      });
      setPriceHistory(res.data.history || []);
    } catch (err) {
      console.error("Failed to fetch price history:", err);
      toast.error("Failed to fetch price history");
      setPriceHistory([]);
    } finally {
      setLoadingPriceHistory(false);
    }
  };

  /* ------------------ Delete Item ------------------ */
  const handleDeleteItem = async (item: Item) => {
    if (!window.confirm(`Are you sure you want to delete "${item.itemName}"?`)) {
      return;
    }

    try {
      const token = sessionStorage.getItem("token");
      await api.delete(`item-delete/${item.id}/`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Item deleted successfully!");
      fetchItems(currentPage, debouncedSearchTerm);
    } catch (err: any) {
      console.error("Delete failed:", err);
      toast.error(err.response?.data?.error || "Failed to delete item");
    }
  };

  /* ------------------ Edit Item ------------------ */
  const handleEditItem = (item: Item) => {
    navigate(`/items/${item.id}/edit`);
  };

  /* ------------------ Refresh ------------------ */
  const handleRefresh = () => {
    setRefreshing(true);
    fetchItems(currentPage, debouncedSearchTerm);
    fetchFilterOptions();
    toast.success("Data refreshed");
  };

  /* ------------------ Reset Filters ------------------ */
  const handleResetFilters = () => {
    setSearchTerm("");
    setBarcodeInput("");
    setAppliedBarcode("");
    setCategoryFilter("All");
    setBrandFilter("All");
    setGroupFilter("All");
    setEntryTypeFilter("All");
    setCurrentPage(1);
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 100);
  };

  /* ------------------ Search Input Handler ------------------ */
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
  };

  /* ------------------ Clear Search ------------------ */
  const handleClearSearch = () => {
    setSearchTerm("");
    setCurrentPage(1);
    searchInputRef.current?.focus();
  };

  /* ------------------ Barcode Handlers ------------------ */
  // Scanner barcode type karke Enter bhejta hai; manual me user Enter dabata hai. Dono ka flow same.
  const handleBarcodeKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      // Barcode DB me sirf letters+numbers store hote hain, isliye scanner ke extra/hidden characters hata do
      const value = e.currentTarget.value.replace(/[^a-zA-Z0-9]/g, "");
      setBarcodeInput(value);
      // Agar value pehle jaisi hi hai to naya fetch nahi hoga, sirf text select rakho
      if (value !== appliedBarcode) {
        refocusBarcodeRef.current = true;
        setAppliedBarcode(value);
        setCurrentPage(1);
      }
      // Text select rakho, taki agla scan purane ko replace kare
      e.currentTarget.select();
    }
  };

  const handleBarcodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setBarcodeInput(value);
    // Input khali kar diya to filter bhi hata do
    if (value === "" && appliedBarcode !== "") {
      refocusBarcodeRef.current = true;
      setAppliedBarcode("");
      setCurrentPage(1);
    }
  };

  

const handleCameraScan = async () => {
  if (cameraScanning) return;
  setCameraScanning(true);
  try {
    const value = await scanBarcodeWithCamera();
    if (!value) {
      toast.info("No barcode detected");
      return;
    }
    // Input box me value dikhao + filter apply karo (gun scan jaisa hi flow)
    setBarcodeInput(value);
    if (value !== appliedBarcode) {
      refocusBarcodeRef.current = false; // mobile par keyboard dobara na khule
      setAppliedBarcode(value);
      setCurrentPage(1);
    }
  } catch (err: any) {
    // User ne scanner cancel kiya to error nahi dikhana
    const msg = String(err?.message || err || "");
    if (!/cancel/i.test(msg)) {
      toast.error(msg || "Camera scan failed");
    }
  } finally {
    setCameraScanning(false);
  }
};

  const handleClearBarcode = () => {
    setBarcodeInput("");
    if (appliedBarcode !== "") {
      setAppliedBarcode("");
      setCurrentPage(1);
    }
    barcodeInputRef.current?.focus();
  };

  // Scanner-friendly: Enter na bhi aaye to scan poora hone ke ~0.4s baad barcode khud apply ho jata hai
  // (Enter dabane par turant apply hota hi hai)
  useEffect(() => {
    const cleaned = barcodeInput.replace(/[^a-zA-Z0-9]/g, "");
    if (cleaned.length < 3 || cleaned === appliedBarcode) return;
    const t = setTimeout(() => {
      refocusBarcodeRef.current = true;
      setAppliedBarcode(cleaned);
      setCurrentPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [barcodeInput, appliedBarcode]);

  /* ------------------ Pagination Handlers ------------------ */
  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  const handlePageSizeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newSize = parseInt(e.target.value);
    setPageSize(newSize);
    setCurrentPage(1);
  };

  const modalColumns = [...branchFields, ...COMMON_VARIANT_COLUMNS];

  /* ------------------ Render ------------------ */
  return (
    <div className="p-6 bg-gray-50 min-h-screen">
      {/* Header */}
      <div className="flex justify-between items-center mb-5">
        <h1 className="text-2xl font-bold text-gray-800">Items List</h1>
        <div className="flex gap-3">
          <button
            onClick={handleRefresh}
            className="bg-gray-500 hover:bg-gray-600 text-white px-4 py-2 rounded shadow flex items-center gap-2"
            title="Refresh"
            disabled={refreshing}
          >
            <FaSync className={refreshing ? "animate-spin" : ""} /> Refresh
          </button>
          {canAdd && (
            <button
              onClick={() => navigate("/items")}
              className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded shadow"
            >
              + Add Item
            </button>
          )}
        </div>
      </div>

      {/* Filters Section */}
      <div className="bg-white rounded-lg shadow-sm p-4 mb-4">
        <div className="flex flex-col gap-4">
          {/* Search Bar */}
          <div className="relative">
            <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search by item name, HSN code, brand, category or group..."
              value={searchTerm}
              onChange={handleSearchChange}
              className="w-full pl-10 pr-10 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {searchTerm && (
              <button
                onClick={handleClearSearch}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                type="button"
              >
                ✕
              </button>
            )}
            {isSearching && (
              <div className="absolute right-12 top-1/2 transform -translate-y-1/2">
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
              </div>
            )}
          </div>

          {/* Filter Dropdowns + chhota Barcode input */}
          <div className="flex flex-wrap gap-3">
            {/* Chhota Barcode Scanner / Manual input */}
{/* Barcode Scanner / Manual input + Camera button */}
<div className="flex items-center gap-2">
  <div className="relative w-48">
    <FaBarcode className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 text-sm" />
    <input
      ref={barcodeInputRef}
      type="text"
      inputMode="text"
      autoComplete="off"
      placeholder="Scan / enter barcode"
      title="Barcode scan karo ya type karke Enter dabao"
      value={barcodeInput}
      onChange={handleBarcodeChange}
      onKeyDown={handleBarcodeKeyDown}
      className="w-full pl-9 pr-8 py-2 text-sm border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 bg-blue-50/40"
    />
    {barcodeInput && (
      <button
        onClick={handleClearBarcode}
        className="absolute right-2 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm"
        type="button"
        title="Clear barcode"
      >
        ✕
      </button>
    )}
  </div>
  {isNativeApp() && (
    <button
      type="button"
      onClick={handleCameraScan}
      disabled={cameraScanning}
      title="Scan barcode with camera"  
      className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white p-2.5 rounded shadow flex items-center justify-center"
    >
      {cameraScanning ? (
        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
      ) : (
        <FaCamera />
      )}
    </button>
  )}
</div>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white min-w-[150px]"
            >
              <option value="All">All Categories</option>
              {filterOptions.categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              value={brandFilter}
              onChange={(e) => {
                setBrandFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white min-w-[150px]"
            >
              <option value="All">All Brands</option>
              {filterOptions.brands.map((brand) => (
                <option key={brand.id} value={brand.id}>
                  {brand.name}
                </option>
              ))}
            </select>

            <select
              value={groupFilter}
              onChange={(e) => {
                setGroupFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white min-w-[150px]"
            >
              <option value="All">All Groups</option>
              {filterOptions.groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
            </select>

            <select
              value={entryTypeFilter}
              onChange={(e) => {
                setEntryTypeFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white min-w-[150px]"
            >
              <option value="All">All Entry Types</option>
              {filterOptions.entry_types.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>

            {/* Reset Filters Button */}
            {(searchTerm ||
              appliedBarcode ||
              barcodeInput ||
              categoryFilter !== "All" ||
              brandFilter !== "All" ||
              groupFilter !== "All" ||
              entryTypeFilter !== "All") && (
              <button
                onClick={handleResetFilters}
                className="px-4 py-2 text-sm text-blue-600 hover:text-blue-800 border border-blue-300 rounded hover:bg-blue-50"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-4 bg-white rounded-xl shadow-sm border border-gray-100 p-1 w-fit">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => {
              setActiveTab(tab.key);
              setCurrentPage(1);
            }}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              activeTab === tab.key
                ? "bg-blue-600 text-white shadow-sm"
                : "text-gray-500 hover:bg-gray-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Table Section */}
      <div
        className={`bg-white rounded-lg shadow overflow-x-auto transition-opacity ${
          loading && filteredItems.length > 0 ? "opacity-50" : ""
        }`}
      >
        {loading && filteredItems.length === 0 ? (
          <div className="flex justify-center items-center p-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            <span className="ml-3 text-gray-600">Searching...</span>
          </div>
        ) : (
          <table className="w-full border-collapse text-sm">
            <thead className="bg-blue-600 text-white">
              <tr>
                <th className="p-3 border border-gray-300 whitespace-nowrap text-left">#</th>
                <th className="p-3 border border-gray-300 whitespace-nowrap text-left">Type</th>
                <th className="p-3 border border-gray-300 whitespace-nowrap text-left">Item Name</th>
                <th className="p-3 border border-gray-300 whitespace-nowrap text-left">Brand</th>
                <th className="p-3 border border-gray-300 whitespace-nowrap text-left">Category</th>
                <th className="p-3 border border-gray-300 whitespace-nowrap text-left">Sub Category</th>
                <th className="p-3 border border-gray-300 whitespace-nowrap text-left">Sub Sub Category</th>
                <th className="p-3 border border-gray-300 whitespace-nowrap text-left">Group</th>
                <th className="p-3 border border-gray-300 whitespace-nowrap text-left">Unit</th>
                <th className="p-3 border border-gray-300 whitespace-nowrap text-left">HSN</th>
                <th className="p-3 border border-gray-300 whitespace-nowrap text-left">Tax</th>
                <th className="p-3 border border-gray-300 whitespace-nowrap text-left">created by</th>
                <th className="p-3 border border-gray-300 whitespace-nowrap text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={13} className="text-center p-8 text-gray-500 border border-gray-300">
                    {appliedBarcode
                      ? `No item found for barcode "${appliedBarcode}"`
                      : searchTerm
                      ? "No matching items found"
                      : "No items found"}
                  </td>
                </tr>
              ) : (
                filteredItems.map((item, index) => (
                  <tr key={item.id} className="border-b hover:bg-gray-50">
                    <td className="p-3 border border-gray-300 whitespace-nowrap">
                      {(currentPage - 1) * pageSize + index + 1}
                    </td>
                    <td className="p-3 border border-gray-300 whitespace-nowrap">
                      <span
                        className={`px-2 py-1 rounded text-xs font-medium ${
                          item.entry_type === "company"
                            ? "bg-purple-100 text-purple-800"
                            : "bg-green-100 text-green-800"
                        }`}
                      >
                        {item.entry_type}
                      </span>
                    </td>
                    <td className="p-3 border border-gray-300 whitespace-nowrap font-medium">
                      {item.itemName}
                    </td>
                    <td className="p-3 border border-gray-300 whitespace-nowrap">
                      {item.brand?.name || "-"}
                    </td>
                    <td className="p-3 border border-gray-300 whitespace-nowrap">
                      {item.category?.name || "-"}
                    </td>
                    <td className="p-3 border border-gray-300 whitespace-nowrap">
                      {item.subCategory?.name || "-"}
                    </td>
                    <td className="p-3 border border-gray-300 whitespace-nowrap">
                      {item.subsubCategory?.name || "-"}
                    </td>
                    <td className="p-3 border border-gray-300 whitespace-nowrap">
                      {item.group?.name || "-"}
                    </td>
                    <td className="p-3 border border-gray-300 whitespace-nowrap">
                      {item.unit?.symbol || item.unit?.name || "-"}
                    </td>
                    <td className="p-3 border border-gray-300 whitespace-nowrap">
                      {item.hsnCode || "-"}
                    </td>
                    <td className="p-3 border border-gray-300 whitespace-nowrap">
                      {item.taxSlab || "-"}
                    </td>
                    <td className="p-3 border border-gray-300 whitespace-nowrap">
                      {item.created_by_name || "-"}
                    </td>
                    <td className="p-3 border border-gray-300 whitespace-nowrap text-center">
                      <div className="flex gap-2 justify-center">
                        <button
                          onClick={() => handleViewVariants(item.id)}
                          className="bg-blue-100 p-2 rounded-full text-blue-600 hover:bg-blue-200"
                          title="View Variants"
                        >
                          <FaEye />
                        </button>
                        {canEditDelete(item) && (
                          <>
                            {canEdit && (
                              <button
                                onClick={() => handleEditItem(item)}
                                className="bg-green-100 p-2 rounded-full text-green-600 hover:bg-green-200"
                                title="Edit Item"
                              >
                                <FaEdit />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                onClick={() => handleDeleteItem(item)}
                                className="bg-red-100 p-2 rounded-full text-red-600 hover:bg-red-200"
                                title="Delete Item"
                              >
                                <FaTrash />
                              </button>
                            )}
                          </>
                        )}
                        {!isSuperAdmin && item.created_by_superadmin && (
                          <span className="text-xs text-gray-400 italic ml-2">Main Branch</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination Section */}
      <div className="flex flex-col sm:flex-row justify-between items-center mt-4 gap-4">
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-700">
            Showing {filteredItems.length > 0 ? (currentPage - 1) * pageSize + 1 : 0}–
            {Math.min(currentPage * pageSize, totalItems)} of {totalItems} items
          </span>

          <select
            value={pageSize}
            onChange={handlePageSizeChange}
            className="px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value={10}>10 per page</option>
            <option value={15}>15 per page</option>
            <option value={25}>25 per page</option>
            <option value={50}>50 per page</option>
          </select>
        </div>

        {totalPages > 0 && (
          <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={handlePageChange} />
        )}
      </div>

      {/* Variants Modal */}
      {selectedItem && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex justify-center items-start pt-20 z-50">
          <div className="bg-white w-11/12 md:w-3/4 lg:w-1/2 rounded-xl shadow-2xl p-5">
            <div className="flex justify-between items-center border-b pb-2 mb-4">
              <h2 className="text-lg font-semibold text-blue-700">Item Variants</h2>
              <button
                onClick={() => setSelectedItem(null)}
                className="text-red-500 text-xl hover:text-red-700"
              >
                ✕
              </button>
            </div>

            <div className="overflow-x-auto max-h-[60vh]">
              <table className="w-full text-sm">
                <thead className="bg-gradient-to-r from-blue-600 to-blue-500 text-white sticky top-0">
                  <tr>
                    <th className="p-2 border">#</th>
                    {modalColumns.map((col) => (
                      <th key={col} className="border p-2">
                        {col.replace(/([A-Z])/g, " $1").trim().toUpperCase()}
                      </th>
                    ))}
                    <th className="border p-2">PRICE HISTORY</th>
                  </tr>
                </thead>
                <tbody>
                  {variants.length === 0 ? (
                    <tr>
                      <td colSpan={modalColumns.length + 2} className="text-center p-4 text-gray-500">
                        No variants found
                      </td>
                    </tr>
                  ) : (
                    variants.map((v, i) => (
                      <tr key={i} className="hover:bg-gray-50">
                        <td className="border p-2 text-center">{i + 1}</td>
                        {modalColumns.map((col) => (
                          <td key={col} className="border p-2">
                            {v[col]?.toString() || "-"}
                          </td>
                        ))}
                        <td className="border p-2 text-center">
                          <button
                            onClick={() =>
                              handleViewPriceHistory(
                                Number(v.id),
                                `${v.size || ""} ${v.color || ""}`.trim() || `Variant #${v.id}`
                              )
                            }
                            className="text-blue-600 hover:text-blue-800 text-xs font-medium underline"
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex justify-center py-4">
              <button
                onClick={() => setSelectedItem(null)}
                className="bg-green-600 text-white px-10 py-2 rounded-md hover:bg-green-700"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Price History Modal */}
      {priceHistory !== null && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex justify-center items-start pt-20 z-[60]">
          <div className="bg-white w-11/12 md:w-2/3 lg:w-1/2 rounded-xl shadow-2xl p-5">
            <div className="flex justify-between items-center border-b pb-2 mb-4">
              <h2 className="text-lg font-semibold text-blue-700">
                Purchase Price History — {priceHistoryVariantLabel}
              </h2>
              <button
                onClick={() => setPriceHistory(null)}
                className="text-red-500 text-xl hover:text-red-700"
              >
                ✕
              </button>
            </div>

            <div className="overflow-x-auto max-h-[60vh]">
              {loadingPriceHistory ? (
                <div className="flex justify-center items-center p-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-gradient-to-r from-blue-600 to-blue-500 text-white sticky top-0">
                    <tr>
                      <th className="p-2 border">Date</th>
                      <th className="p-2 border">Old Price</th>
                      <th className="p-2 border">New Price</th>
                      <th className="p-2 border">Source</th>
                      <th className="p-2 border">Reference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {priceHistory.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center p-4 text-gray-500">
                          No price changes recorded yet
                        </td>
                      </tr>
                    ) : (
                      priceHistory.map((h) => (
                        <tr key={h.id} className="hover:bg-gray-50">
                          <td className="border p-2 whitespace-nowrap">
                            {new Date(h.changed_at).toLocaleString()}
                          </td>
                          <td className="border p-2">
                            {h.old_price === null ? "—" : `₹${Number(h.old_price).toFixed(2)}`}
                          </td>
                          <td className="border p-2 font-medium">₹{Number(h.new_price).toFixed(2)}</td>
                          <td className="border p-2">{h.source}</td>
                          <td className="border p-2">{h.reference || "-"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
            <div className="flex justify-center py-4">
              <button
                onClick={() => setPriceHistory(null)}
                className="bg-green-600 text-white px-10 py-2 rounded-md hover:bg-green-700"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AddItems;