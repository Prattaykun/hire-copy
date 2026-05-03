import sys
import os
import inspect
from uuid import UUID
from datetime import datetime
from typing import Optional, List, Dict, Any, get_origin, get_args
from enum import Enum

# Add backend to path to import models
sys.path.append(os.path.join(os.getcwd(), 'web', 'backend'))

try:
    from models import User, Organization, Job, Candidate, Department, Interview, Assessment
except ImportError as e:
    print(f"Error importing models: {e}")
    sys.exit(1)

def map_type_to_sql(py_type):
    if py_type == UUID:
        return "uuid"
    elif py_type == str:
        return "text"
    elif py_type == int:
        return "integer"
    elif py_type == float:
        return "float"
    elif py_type == bool:
        return "boolean"
    elif py_type == datetime:
        return "timestamp with time zone"
    elif inspect.isclass(py_type) and issubclass(py_type, Enum):
        return "text" # Store Enums as text
    # Handle Optional[T]
    if get_origin(py_type) is Optional or get_origin(py_type) is None and type(None) in get_args(py_type):
        args = get_args(py_type)
        if args:
             return map_type_to_sql(args[0])
    # Handle List, Dict (JSON)
    if get_origin(py_type) in (list, dict, List, Dict):
        return "jsonb"
    
    return "text" # Fallback

def generate_create_table(model):
    table_name = model.__name__.lower() + "s" # pluralize (simple)
    fields = model.model_fields
    
    sql = f"create table if not exists {table_name} (\n"
    
    col_defs = []
    for name, field in fields.items():
        # Special handling for vectors
        if name == "embedding":
            sql_type = "vector(768)" # Assuming nomic-embed-text-v1.5 or similar via Groq
        else:
            sql_type = map_type_to_sql(field.annotation)
            
        # Check if primary key (simplistic assumption: id field)
        primary = "primary key" if name == "id" else ""
        
        # Check if nullable (Optional)
        is_optional = False
        if get_origin(field.annotation) is Optional:
            is_optional = True
        
        not_null = "" if is_optional else "not null"
        
        col_def = f"  {name} {sql_type} {primary} {not_null}".strip()
        col_defs.append(col_def)
    
    sql += ",\n".join(col_defs)
    sql += "\n);\n"
    
    # RLS
    sql += f"alter table {table_name} enable row level security;\n"
    sql += f"create policy \"Enable read access for all users\" on {table_name} for select using (true);\n\n"
    
    return sql

def main():
    models = [Organization, Department, Job, Candidate, Assessment, Interview]
    output_file = os.path.join(os.getcwd(), 'web', 'schemas', 'generated_schema.sql')
    
    with open(output_file, 'w') as f:
        f.write("-- Auto-generated schema based on Pydantic models\n")
        f.write("-- Generated at: " + datetime.now().isoformat() + "\n\n")

        schemas_dir = os.path.dirname(output_file)
        
        # Prepend extensions.sql if it exists
        extensions_path = os.path.join(schemas_dir, "extensions.sql")
        if os.path.exists(extensions_path):
             print(f"Prepending extensions.sql...")
             f.write(f"-- Content from extensions.sql\n")
             with open(extensions_path, 'r') as ef:
                  f.write(ef.read() + "\n\n")

        for model in models:
            f.write(generate_create_table(model))
            
        # Append other manual SQL files (excluding extensions.sql and generated_schema.sql)
        # Priority list (user.sql)
        priority_files = ["user.sql"]
        for filename in priority_files:
             filepath = os.path.join(schemas_dir, filename)
             if os.path.exists(filepath):
                  print(f"Appending {filename}...")
                  f.write(f"\n-- Content from {filename}\n")
                  with open(filepath, 'r') as mf:
                       f.write(mf.read() + "\n")

        for filename in os.listdir(schemas_dir):
            if filename.endswith(".sql") and filename != "generated_schema.sql" and filename != "extensions.sql" and filename not in priority_files:
                manual_file_path = os.path.join(schemas_dir, filename)
                print(f"Appending {filename}...")
                f.write(f"\n-- Content from {filename}\n")
                with open(manual_file_path, 'r') as mf:
                    f.write(mf.read() + "\n")
            
    print(f"Schema generated at {output_file}")

if __name__ == "__main__":
    main()
