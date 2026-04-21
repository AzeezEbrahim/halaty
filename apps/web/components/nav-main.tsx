"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@workspace/ui/components/sidebar"
import type { Icon } from "@tabler/icons-react"

type NavItem = {
  title: string
  url: string
  icon?: Icon
  id?: string
}

export function NavMain({
  items,
  label,
  groupId,
}: {
  items: NavItem[]
  label?: string
  groupId?: string
}) {
  const pathname = usePathname()
  const { setOpen, isMobile } = useSidebar()

  const isActive = (url: string) => {
    if (url === '/dashboard') return pathname === '/dashboard'
    return pathname === url || pathname.startsWith(url + '/')
  }

  const handleClick = () => {
    if (isMobile) {
      setOpen(false)
    }
  }

  return (
    <SidebarGroup id={groupId}>
      {label && <SidebarGroupLabel>{label}</SidebarGroupLabel>}
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => (
            <SidebarMenuItem key={item.title} id={item.id}>
              <SidebarMenuButton
                tooltip={item.title}
                asChild
                isActive={isActive(item.url)}
              >
                <Link href={item.url} onClick={handleClick}>
                  {item.icon && <item.icon />}
                  <span>{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
