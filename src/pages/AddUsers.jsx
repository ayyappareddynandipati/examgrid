import React, { useState, useRef, useCallback, useEffect } from 'react';
import axios from 'axios';
import { FiUpload, FiDownload, FiUser, FiLock, FiUserPlus } from 'react-icons/fi';
import { MdOutlineDownloadForOffline, MdOutlineAdminPanelSettings, MdOutlineSchool } from 'react-icons/md';
import { AiOutlinePlus, AiOutlineLoading3Quarters } from 'react-icons/ai';
import { RiShieldUserLine } from 'react-icons/ri';
import { useToast } from './ToastProvider';
import { Form, Field } from '../components/Form';
import { readExcel, saveExcel } from '../utils/excel';

const LABEL = 'block text-sm font-medium text-gray-700 mb-1';
const LIST_LIMIT = 50; // rows shown at once; search finds the rest
const withIcon = (icon) => (input) => (
  <div className="relative">
    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
      {icon}
    </div>
    {input}
  </div>
);

const AddUser = () => {
  const { showToast } = useToast();
  const [formData, setFormData] = useState({
    userId: '',
    name: '',
    password: '',
    role: 'student',
  });

  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [exportRole, setExportRole] = useState('all');
  const [users, setUsers] = useState(null); // null while loading
  const [listFailed, setListFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [listRole, setListRole] = useState('all');
  const fileInputRef = useRef(null);

  const loadUsers = useCallback(async () => {
    try {
      const { data } = await axios.get(`${import.meta.env.VITE_API_URL}/api/auth/export-users`);
      setUsers(data.users ?? []);
      setListFailed(false);
    } catch (error) {
      console.error('Error loading users:', error);
      setListFailed(true);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const query = search.trim().toLowerCase();
  const found = (users ?? []).filter((user) =>
    (listRole === 'all' || user.role === listRole) &&
    `${user.userId} ${user.name}`.toLowerCase().includes(query));

  const handleChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.post(`${import.meta.env.VITE_API_URL}/api/auth/add`, formData);
      showToast('User added successfully!', 'success');
      setFormData({ userId: '', name: '', password: '', role: 'student' });
      loadUsers();
    } catch (err) {
      if (
        err.response &&
        err.response.status === 400 &&
        err.response.data.msg?.toLowerCase().includes('already exists')
      ) {
        showToast(`User ID "${formData.userId}" already exists!`, 'error');
      } else {
        showToast(err.response?.data?.msg || 'Failed to add user. Please try again.', 'error');
      }
    }
    setLoading(false);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);
    try {
      const rawUsers = await readExcel(file);

      const users = rawUsers.map((user) => ({
        userId: String(user.userId),
        name: String(user.name),
        password: String(user.password),
        role: user.role?.toLowerCase() || 'student',
      }));


      if (!users.length) {
        showToast('Uploaded file is empty.', 'error');
        setUploading(false);
        e.target.value = null;
        return;
      }

      const res = await axios.post(`${import.meta.env.VITE_API_URL}/api/auth/add-multiple`, { users });

      loadUsers();
      const { results } = res.data;
      const skipped = results.filter(r => r.status === 'Skipped');
      const success = results.filter(r => r.status === 'Success');

      if (success.length > 0) {
        showToast(`${success.length} user(s) added successfully.`, 'success');
      }

      if (skipped.length > 0) {
        showToast(`${skipped.length} user(s) skipped (already exist).`, 'warning');
      }

      const failed = results.filter(r => r.status === 'Failed');
      if (failed.length > 0) {
        showToast(`${failed.length} user(s) not added. ${failed[0].userId}: ${failed[0].msg}`, 'error');
      }

    } catch {
      showToast('Failed to upload users. Please try again.', 'error');
    }

    setUploading(false);
    e.target.value = null;
  };

  const downloadTemplate = async () => {
    const templateData = [
      { userId: 'U001', name: 'John Doe', password: 'Welcome-U001', role: 'student' },
    ];
    try {
      await saveExcel({ Template: templateData }, 'UserTemplate.xlsx');
      showToast('Template downloaded successfully!', 'success');
    } catch {
      showToast('Could not create the Excel file. Please try again.', 'error');
    }
  };

  const exportUsers = async () => {
    try {
      const url =
        exportRole === 'all'
          ? `${import.meta.env.VITE_API_URL}/api/auth/export-users`
          : `${import.meta.env.VITE_API_URL}/api/auth/export-users?role=${exportRole}`;

      const res = await axios.get(url);
      if (!res.data.users || res.data.users.length === 0) {
        showToast('No users found to export.', 'error');
        return;
      }

      const fileName = exportRole === 'all' ? 'AllUsers.xlsx' : `${exportRole}Users.xlsx`;
      await saveExcel({ Users: res.data.users }, fileName);

      showToast('Users exported successfully!', 'success');
    } catch {
      showToast('Failed to export users. Please try again.', 'error');
    }
  };

  const getRoleIcon = (role) => {
    switch (role) {
      case 'admin':
        return <MdOutlineAdminPanelSettings className="w-5 h-5" />;
      case 'invigilator':
        return <RiShieldUserLine className="w-5 h-5" />;
      case 'student':
        return <MdOutlineSchool className="w-5 h-5" />;
      default:
        return <FiUser className="w-5 h-5" />;
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 min-h-screen bg-[#f5f7fa] text-sm">
      <div>
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 md:mb-8">
          <div className="mb-4 md:mb-0">
            <h1 className="page-title mb-1">
              User management
            </h1>
            <p className="text-gray-600">
              Easily manage user accounts and permissions
            </p>
          </div>
          
          <div className="w-full md:w-auto flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-3">
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="btn btn-plain"
            >
              {uploading ? (
                <AiOutlineLoading3Quarters className="animate-spin w-5 h-5" />
              ) : (
                <FiUpload className="w-5 h-5" />
              )}
              <span>{uploading ? 'Uploading...' : 'Bulk Upload'}</span>
            </button>

            <button
              onClick={downloadTemplate}
              className="btn btn-plain"
            >
              <FiDownload className="w-5 h-5" />
              <span>Template</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
          <div className="lg:col-span-2 ui-card p-4 sm:p-6">
            <div className="flex items-center space-x-3 mb-4 sm:mb-6">
              <div className="p-2 bg-[#eceff4] rounded-lg">
                <FiUserPlus className="w-5 h-5 text-[#1e3a8a]" />
              </div>
              <h2 className="section-title">Add New User</h2>
            </div>

            <Form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                <Field name="userId" label="User ID" required labelClass={LABEL} wrap={withIcon(<FiUser className="h-5 w-5 text-gray-500" />)}>
                  <input
                    type="text"
                    value={formData.userId}
                    onChange={handleChange}
                    className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a] transition"
                    placeholder="e.g. U001"
                  />
                </Field>

                <Field name="name" label="Full Name" required labelClass={LABEL} wrap={withIcon(<FiUser className="h-5 w-5 text-gray-500" />)}>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={handleChange}
                    className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a] transition"
                    placeholder="John Doe"
                  />
                </Field>
              </div>

              <div className="space-y-1">
                <Field name="password" label="Password" required labelClass={LABEL} wrap={withIcon(<FiLock className="h-5 w-5 text-gray-500" />)}>
                  <input
                    type="password"
                    value={formData.password}
                    onChange={handleChange}
                    className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a] transition"
                    placeholder="••••••••"
                    minLength={8}
                  />
                </Field>
                <p className="text-xs text-gray-600">At least 8 characters. The user must change it at the first sign-in.</p>
              </div>

              <div className="space-y-1">
                <label className="block text-sm font-medium text-gray-700">Role</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                  {['student', 'invigilator', 'admin'].map((role) => (
                    <label
                      key={role}
                      className={`flex items-center space-x-2 p-2 sm:p-3 rounded-lg border cursor-pointer transition-all ${
                        formData.role === role
                          ? 'border-[#1e3a8a] bg-blue-50'
                          : 'border-gray-300 hover:border-gray-400'
                      }`}
                    >
                      <input
                        type="radio"
                        name="role"
                        value={role}
                        checked={formData.role === role}
                        onChange={handleChange}
                        className="hidden"
                      />
                      <div className={`w-4 sm:w-5 h-4 sm:h-5 rounded-full border flex items-center justify-center ${
                        formData.role === role ? 'border-[#1e3a8a] bg-[#1e3a8a]' : 'border-gray-400'
                      }`}>
                        {formData.role === role && (
                          <div className="w-1.5 sm:w-2 h-1.5 sm:h-2 rounded-full bg-white"></div>
                        )}
                      </div>
                      <div className="flex items-center space-x-2">
                        {getRoleIcon(role)}
                        <span className="capitalize">{role}</span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary w-full mt-4"
              >
                {loading ? (
                  <>
                    <AiOutlineLoading3Quarters className="animate-spin w-4 sm:w-5 h-4 sm:h-5" />
                    <span>Adding User...</span>
                  </>
                ) : (
                  <>
                    <AiOutlinePlus className="w-4 sm:w-5 h-4 sm:h-5" />
                    <span>Add User</span>
                  </>
                )}
              </button>
            </Form>
          </div>

          <div className="ui-card p-4 sm:p-6">
            <div className="flex items-center space-x-3 mb-4 sm:mb-6">
              <div className="p-2 bg-[#eceff4] rounded-lg">
                <MdOutlineDownloadForOffline className="w-5 h-5 text-[#1e3a8a]" />
              </div>
              <h2 className="section-title">Export Users</h2>
            </div>

            <div className="space-y-3 sm:space-y-4">
              <div className="space-y-1 sm:space-y-2">
                <label className="block text-sm font-medium text-gray-700">Filter by Role</label>
                <select
                  value={exportRole}
                  onChange={(e) => setExportRole(e.target.value)}
                  className="w-full px-3 sm:px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-[#1e3a8a] transition"
                >
                  <option value="all">All Users</option>
                  <option value="student">Students Only</option>
                  <option value="invigilator">Invigilators Only</option>
                  <option value="admin">Admins Only</option>
                </select>
              </div>

              <button
                onClick={exportUsers}
                className="btn btn-plain w-full"
              >
                <FiDownload className="w-4 sm:w-5 h-4 sm:h-5" />
                <span>Export to Excel</span>
              </button>

              <div className="p-3 sm:p-4 bg-blue-50 rounded-lg border border-blue-100 mt-4 sm:mt-6">
                <h3 className="text-xs sm:text-sm font-medium text-blue-800 mb-1 sm:mb-2">Export Tips</h3>
                <ul className="text-xs text-blue-700 space-y-1">
                  <li>• Select a role to filter exported users</li>
                  <li>• Passwords are never in the file</li>
                  <li>• Files are downloaded in Excel format</li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        <section className="ui-card mt-6 overflow-hidden">
          <div className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-3">
            <h2 className="section-title sm:mr-auto">Existing users</h2>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search users"
              placeholder="Search by ID or name"
              className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a]"
            />
            <select
              value={listRole}
              onChange={(e) => setListRole(e.target.value)}
              aria-label="Show role"
              className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1e3a8a]"
            >
              <option value="all">All roles</option>
              <option value="student">Students</option>
              <option value="invigilator">Invigilators</option>
              <option value="admin">Admins</option>
            </select>
          </div>

          {listFailed ? (
            <p role="alert" className="px-6 pb-6 text-red-700">
              Could not load the users.{' '}
              <button type="button" onClick={loadUsers} className="underline">Try again</button>
            </p>
          ) : users === null ? (
            <p role="status" className="px-6 pb-6 text-gray-600">Loading users…</p>
          ) : found.length === 0 ? (
            <p className="px-6 pb-6 text-gray-600">No users found.</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 text-left text-gray-700">
                    <tr>
                      <th className="px-6 py-3 font-semibold">User ID</th>
                      <th className="px-6 py-3 font-semibold">Name</th>
                      <th className="px-6 py-3 font-semibold">Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {found.slice(0, LIST_LIMIT).map((user) => (
                      <tr key={user._id}>
                        <td className="px-6 py-3 font-mono-tabular text-[13px]">{user.userId}</td>
                        <td className="px-6 py-3">{user.name}</td>
                        <td className="px-6 py-3 capitalize">{user.role}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="px-6 py-3 border-t border-gray-200 text-gray-600">
                {found.length > LIST_LIMIT
                  ? `Showing ${LIST_LIMIT} of ${found.length}. Search to find the others.`
                  : `${found.length} ${found.length === 1 ? 'user' : 'users'}`}
              </p>
            </>
          )}
        </section>

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx, .xls"
          onChange={handleFileUpload}
          className="hidden"
        />
      </div>
    </div>
  );
};

export default AddUser;