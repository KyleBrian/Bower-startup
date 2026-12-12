"use client"

import type React from "react"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2, AlertCircle } from "lucide-react"
import { apiFetch, ApiError } from "@/lib/api/client"

interface PropertyFormProps {
  property?: any
  isEditing?: boolean
}

export function PropertyForm({ property, isEditing = false }: PropertyFormProps) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    name: property?.name || "",
    address: property?.address || "",
    city: property?.city || "",
    county: property?.county || "",
    type: property?.type || "",
    bedrooms: property?.bedrooms || "",
    bathrooms: property?.bathrooms || "",
    rent_amount: property?.rent_amount || "",
    deposit_amount: property?.deposit_amount || "",
    status: property?.status || "vacant",
    description: property?.description || "",
    amenities: property?.amenities?.join(", ") || "",
    company_id: property?.company_id || "",
    landlord_id: property?.landlord_id || "",
    managing_agent_id: property?.managing_agent_id || "",
    assigned_member_id: property?.assigned_member_id || "",
  })

  const [relationshipRows, setRelationshipRows] = useState<any[]>([
    { role: "owner", name: "", email: "", phone: "", ownership_percentage: "100", management_scope: "", is_primary: true },
  ])
  const [workspaces, setWorkspaces] = useState<any[]>([])
  const [workspaceLoading, setWorkspaceLoading] = useState(true)

  useEffect(() => {
    let active = true
    fetch("/api/company/contexts", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Could not load company workspaces")))
      .then((payload) => { if (active) setWorkspaces(payload.workspaces ?? []) })
      .catch((loadError) => { if (active) { setWorkspaces([]); setError(loadError instanceof Error ? loadError.message : "Could not load company workspaces") } })
      .finally(() => { if (active) setWorkspaceLoading(false) })

    if (isEditing && property?.id) {
      fetch(`/api/properties/${property.id}`, { cache: "no-store" })
        .then((response) => response.ok ? response.json() : Promise.reject(new Error("Could not load property relationships")))
        .then((record) => {
          if (!active) return
          setFormData((previous) => ({
            ...previous,
            company_id: record.company_id ?? "",
            landlord_id: record.landlord_id ?? "",
            managing_agent_id: record.managing_agent_id ?? "",
            assigned_member_id: record.assigned_member_id ?? "",
          }))
          const rows = (record.ownership_relationships ?? []).map((item: any) => {
            const contact = Array.isArray(item.contact) ? item.contact[0] : item.contact
            return {
              contact_id: item.contact_id,
              role: item.role,
              name: contact?.name ?? "",
              email: contact?.email ?? "",
              phone: contact?.phone ?? "",
              ownership_percentage: item.ownership_percentage == null ? "" : String(item.ownership_percentage),
              management_scope: item.management_scope ?? "",
              is_primary: item.is_primary ?? false,
            }
          })
          if (rows.length) setRelationshipRows(rows)
        })
        .catch((loadError) => {
          if (active) setError(loadError instanceof Error ? loadError.message : "Could not load existing property relationships")
        })
    }
    return () => { active = false }
  }, [isEditing, property?.id])

  const selectedWorkspace = workspaces.find((workspace) => workspace.id === formData.company_id)
  const canManageRelationships = !formData.company_id || ["admin", "manager"].includes(selectedWorkspace?.role)
  const ownerShareTotal = relationshipRows
    .filter((row) => row.role === "owner")
    .reduce((total, row) => total + (Number(row.ownership_percentage) || 0), 0)

  const updateRelationship = (index: number, field: string, value: string) => {
    setRelationshipRows((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value, ...(field === "role" && value !== "owner" ? { ownership_percentage: "" } : {}) } : row))
  }

  const addRelationship = (role: string) => {
    setRelationshipRows((rows) => [...rows, {
      role, name: "", email: "", phone: "",
      ownership_percentage: role === "owner" ? "" : "",
      management_scope: "", is_primary: false,
    }])
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      if (!isEditing && formData.company_id && !canManageRelationships) throw new Error("Only company administrators and managers can add properties to this company workspace.")
      const relationships = relationshipRows.filter((row) => row.name.trim()).map((row) => ({
        ...(row.contact_id ? { contact_id: row.contact_id } : {}),
        role: row.role,
        name: row.name.trim(),
        email: row.email.trim() || null,
        phone: row.phone.trim() || null,
        ownership_percentage: row.role === "owner" ? Number(row.ownership_percentage) : null,
        management_scope: row.management_scope.trim() || null,
        is_primary: Boolean(row.is_primary),
      }))
      const owners = relationships.filter((row) => row.role === "owner")
      if (owners.length === 0) throw new Error("Add at least one legal owner before saving this property.")
      if (owners.some((owner) => { const share = owner.ownership_percentage; return !owner.name || typeof share !== "number" || !Number.isFinite(share) || share <= 0 })) {
        throw new Error("Each legal owner needs a name and a positive ownership percentage.")
      }
      const shareTotal = owners.reduce((sum, owner) => sum + Number(owner.ownership_percentage), 0)
      if (Math.round(shareTotal * 100) !== 10000) throw new Error("Legal ownership percentages must total exactly 100%.")
      if (relationshipRows.some((row) => row.name.trim() && row.role !== "owner" && row.ownership_percentage)) {
        throw new Error("Only legal owners can have an ownership percentage.")
      }

      const propertyData = {
        name: formData.name,
        address: formData.address,
        city: formData.city || "Nairobi",
        county: formData.county || "Nairobi",
        type: formData.type,
        bedrooms: formData.bedrooms ? Number.parseInt(formData.bedrooms) : null,
        bathrooms: formData.bathrooms ? Number.parseFloat(formData.bathrooms) : null,
        rent_amount: formData.rent_amount ? Number.parseFloat(formData.rent_amount) : 0,
        deposit_amount: formData.deposit_amount ? Number.parseFloat(formData.deposit_amount) : null,
        status: formData.status,
        description: formData.description || null,
        amenities: formData.amenities
          ? formData.amenities.split(",").map((item: string) => item.trim()).filter(Boolean)
          : [],
        ...(canManageRelationships ? {
          ownership_relationships: relationships,
          company_id: formData.company_id || null,
          landlord_id: formData.landlord_id || null,
          managing_agent_id: formData.managing_agent_id || null,
          assigned_member_id: formData.assigned_member_id || null,
        } : {}),
      }

      const url = isEditing && property
        ? `/api/properties/${property.id}`
        : "/api/properties"
      const method = isEditing && property ? "PUT" : "POST"

      await apiFetch(url, { method, body: propertyData })

      router.push("/dashboard/properties")
      router.refresh()
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Please try again."
      setError(`Error saving property: ${msg}`)
    } finally {
      setLoading(false)
    }
  }

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>{isEditing ? "Edit Property" : "Property Information"}</CardTitle>
        <CardDescription>
          {isEditing ? "Update the property details" : "Fill in the details for your rental property"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">Property Name *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => handleChange("name", e.target.value)}
                placeholder="e.g., Sunset Apartments Unit 1A"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="type">Property Type *</Label>
              <Select value={formData.type} onValueChange={(value) => handleChange("type", value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="apartment">Apartment</SelectItem>
                  <SelectItem value="house">House</SelectItem>
                  <SelectItem value="maisonette">Maisonette</SelectItem>
                  <SelectItem value="bedsitter">Bedsitter</SelectItem>
                  <SelectItem value="studio">Studio</SelectItem>
                  <SelectItem value="commercial">Commercial</SelectItem>
                  <SelectItem value="land">Land/Plot</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="address">Address *</Label>
            <Textarea
              id="address"
              value={formData.address}
              onChange={(e) => handleChange("address", e.target.value)}
              placeholder="Full property address"
              required
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="city">City</Label>
              <Input
                id="city"
                value={formData.city}
                onChange={(e) => handleChange("city", e.target.value)}
                placeholder="e.g., Nairobi"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="county">County</Label>
              <Input
                id="county"
                value={formData.county}
                onChange={(e) => handleChange("county", e.target.value)}
                placeholder="e.g., Nairobi"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="bedrooms">Bedrooms</Label>
              <Input
                id="bedrooms"
                type="number"
                value={formData.bedrooms}
                onChange={(e) => handleChange("bedrooms", e.target.value)}
                placeholder="0"
                min="0"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bathrooms">Bathrooms</Label>
              <Input
                id="bathrooms"
                type="number"
                step="0.5"
                value={formData.bathrooms}
                onChange={(e) => handleChange("bathrooms", e.target.value)}
                placeholder="0"
                min="0"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="rent_amount">Monthly Rent (KSH) *</Label>
              <Input
                id="rent_amount"
                type="number"
                step="0.01"
                value={formData.rent_amount}
                onChange={(e) => handleChange("rent_amount", e.target.value)}
                placeholder="0.00"
                min="0"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="deposit_amount">Security Deposit (KSH)</Label>
              <Input
                id="deposit_amount"
                type="number"
                step="0.01"
                value={formData.deposit_amount}
                onChange={(e) => handleChange("deposit_amount", e.target.value)}
                placeholder="0.00"
                min="0"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="status">Status</Label>
            <Select value={formData.status} onValueChange={(value) => handleChange("status", value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="vacant">Vacant</SelectItem>
                <SelectItem value="occupied">Occupied</SelectItem>
                <SelectItem value="maintenance">Under Maintenance</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <section className="space-y-5 rounded-xl border p-4">
            <div>
              <h3 className="font-semibold">Legal ownership</h3>
              <p className="text-sm text-muted-foreground">Record every legal owner and their exact share. The combined ownership must equal 100%.</p>
            </div>
            {relationshipRows.map((row, index) => (
              <div key={row.contact_id || index} className="space-y-3 rounded-lg border border-border/70 p-3">
                <div className="flex items-center justify-between gap-3">
                  <Label>Relationship {index + 1}</Label>
                  {(row.role !== "owner" || relationshipRows.filter((item) => item.role === "owner").length > 1) && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setRelationshipRows((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}>Remove</Button>
                  )}
                </div>
                <fieldset disabled={!canManageRelationships} className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor={`relationship-role-${index}`}>Relationship type</Label>
                    <Select value={row.role} onValueChange={(value) => updateRelationship(index, "role", value)}>
                      <SelectTrigger id={`relationship-role-${index}`}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="owner">Legal owner</SelectItem>
                        <SelectItem value="manager">External property manager</SelectItem>
                        <SelectItem value="agent">External agent</SelectItem>
                        <SelectItem value="agency">External agency</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`owner-name-${index}`}>{row.role === "owner" ? "Full legal name *" : "Contact / organisation name *"}</Label>
                    <Input id={`owner-name-${index}`} value={row.name} onChange={(event) => updateRelationship(index, "name", event.target.value)} required={row.role === "owner"} placeholder={row.role === "owner" ? "Legal owner name" : "Contact name"} />
                  </div>
                  {row.role === "owner" ? (
                    <div className="space-y-1.5">
                      <Label htmlFor={`owner-share-${index}`}>Ownership share (%) *</Label>
                      <Input id={`owner-share-${index}`} type="number" min="0.01" max="100" step="0.01" value={row.ownership_percentage} onChange={(event) => updateRelationship(index, "ownership_percentage", event.target.value)} required placeholder="e.g. 50" />
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <Label htmlFor={`owner-scope-${index}`}>Management scope</Label>
                      <Input id={`owner-scope-${index}`} value={row.management_scope} onChange={(event) => updateRelationship(index, "management_scope", event.target.value)} placeholder="e.g. Leasing, inspections" />
                    </div>
                  )}
                  <div className="space-y-1.5"><Label htmlFor={`owner-email-${index}`}>Email</Label><Input id={`owner-email-${index}`} type="email" value={row.email} onChange={(event) => updateRelationship(index, "email", event.target.value)} placeholder="contact@example.com" /></div>
                  <div className="space-y-1.5"><Label htmlFor={`owner-phone-${index}`}>Phone</Label><Input id={`owner-phone-${index}`} value={row.phone} onChange={(event) => updateRelationship(index, "phone", event.target.value)} placeholder="+254..." /></div>
                </fieldset>
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" disabled={!canManageRelationships} onClick={() => addRelationship("owner")}>Add legal owner</Button><Button type="button" variant="outline" size="sm" disabled={!canManageRelationships} onClick={() => addRelationship("manager")}>Add external manager</Button><Button type="button" variant="outline" size="sm" disabled={!canManageRelationships} onClick={() => addRelationship("agent")}>Add external agent</Button><Button type="button" variant="outline" size="sm" disabled={!canManageRelationships} onClick={() => addRelationship("agency")}>Add external agency</Button></div>
              <p className={ownerShareTotal === 100 ? "text-sm font-medium text-emerald-600" : "text-sm text-muted-foreground"}>Legal ownership: {ownerShareTotal.toFixed(2)}% / 100%</p>
            </div>
            <div className="border-t pt-4">
              <h4 className="font-semibold">Management company and team assignment</h4>
              <p className="mb-3 text-sm text-muted-foreground">Connect this property to an agency workspace and accountable team members. Each legal owner will receive a managed-landlord portfolio record in that agency automatically.</p>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Management company / agency</Label>
                  <Select value={formData.company_id || "none"} onValueChange={(value) => setFormData((previous) => ({ ...previous, company_id: value === "none" ? "" : value, landlord_id: "", managing_agent_id: "", assigned_member_id: "" }))}>
                    <SelectTrigger><SelectValue placeholder={workspaceLoading ? "Loading workspaces…" : "Select agency workspace"} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No company workspace</SelectItem>
                      {workspaces.map((workspace) => <SelectItem key={workspace.id} value={workspace.id}>{workspace.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Managing agent</Label>
                  <Select value={formData.managing_agent_id || "none"} onValueChange={(value) => handleChange("managing_agent_id", value === "none" ? "" : value)} disabled={!selectedWorkspace}>
                    <SelectTrigger><SelectValue placeholder="Select responsible agent" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No managing agent assigned</SelectItem>
                      {(selectedWorkspace?.members ?? []).map((member: any) => <SelectItem key={member.id} value={member.id}>{member.name} · {member.role}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Operational owner</Label>
                  <Select value={formData.assigned_member_id || "none"} onValueChange={(value) => handleChange("assigned_member_id", value === "none" ? "" : value)} disabled={!selectedWorkspace}>
                    <SelectTrigger><SelectValue placeholder="Assign a team member" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Unassigned</SelectItem>
                      {(selectedWorkspace?.members ?? []).map((member: any) => <SelectItem key={member.id} value={member.id}>{member.name} · {member.role}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {!workspaceLoading && workspaces.length === 0 ? <p className="mt-2 text-xs text-muted-foreground">No company workspace is available to this account. Personal property ownership can still be recorded here.</p> : null}
            </div>
          </section>

          <div className="space-y-2">
            <Label htmlFor="amenities">Amenities</Label>
            <Input
              id="amenities"
              value={formData.amenities}
              onChange={(e) => handleChange("amenities", e.target.value)}
              placeholder="e.g., Pool, Gym, Parking, Laundry (comma separated)"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => handleChange("description", e.target.value)}
              placeholder="Additional details about the property..."
              rows={4}
            />
          </div>

          <div className="flex gap-4">
            <Button type="submit" disabled={loading || (workspaceLoading && Boolean(formData.company_id))} className="bg-primary hover:bg-primary/90">
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {isEditing ? "Updating..." : "Creating..."}
                </>
              ) : (
                <>{isEditing ? "Update Property" : "Create Property"}</>
              )}
            </Button>
            <Button type="button" variant="outline" onClick={() => router.back()}>
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
