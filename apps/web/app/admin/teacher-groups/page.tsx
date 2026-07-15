'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { TeacherGroup } from '@school-portal/shared';
import { apiClient, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export default function AdminTeacherGroupsPage() {
  const [groups, setGroups] = useState<TeacherGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const loadGroups = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiClient.get<TeacherGroup[]>('/api/v0/admin/teacher-groups');
      setGroups(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load teacher groups');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post<TeacherGroup>('/api/v0/admin/teacher-groups', { name: newName });
      setNewName('');
      await loadGroups();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create teacher group');
    } finally {
      setSubmitting(false);
    }
  }

  function startRename(group: TeacherGroup) {
    setRenamingId(group.id);
    setRenameValue(group.name);
  }

  async function submitRename(id: string) {
    setError(null);
    try {
      await apiClient.patch<TeacherGroup>(`/api/v0/admin/teacher-groups/${id}`, { name: renameValue });
      setRenamingId(null);
      await loadGroups();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to rename teacher group');
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      await apiClient.delete(`/api/v0/admin/teacher-groups/${id}`);
      await loadGroups();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete teacher group');
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <h1 className="text-xl font-semibold">Teacher Groups</h1>

      <form onSubmit={handleCreate} className="flex items-end gap-2">
        <div className="flex-1 space-y-2">
          <label htmlFor="new-group-name" className="text-sm font-medium">
            New group name
          </label>
          <Input
            id="new-group-name"
            required
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
          />
        </div>
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Adding…' : 'Add group'}
        </Button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((group) => (
              <TableRow key={group.id}>
                <TableCell>
                  {renamingId === group.id ? (
                    <Input value={renameValue} onChange={(event) => setRenameValue(event.target.value)} />
                  ) : (
                    group.name
                  )}
                </TableCell>
                <TableCell className="flex gap-2">
                  {renamingId === group.id ? (
                    <Button size="sm" onClick={() => submitRename(group.id)}>
                      Save
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" onClick={() => startRename(group)}>
                      Rename
                    </Button>
                  )}
                  <Button variant="destructive" size="sm" onClick={() => handleDelete(group.id)}>
                    Delete
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
