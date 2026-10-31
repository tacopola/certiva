import { Link } from "react-router";

// Employee name that links to their profile
export function EmployeeLink({ id, name }: { id: number; name: string }) {
  return (
    <Link
      to={`/hr/employees/${id}`}
      onClick={(e) => e.stopPropagation()}
      className="font-medium text-foreground hover:text-primary hover:underline"
    >
      {name}
    </Link>
  );
}
