import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

// Invoked only by the free demo blueprint. Existing users and passwords
// survive cold starts, deploys, and changes made through the application.
const db = new PrismaClient();
try {
  if (!(await db.organization.count())) {
    const passwords = [process.env.DEMO_OWNER_PASSWORD, process.env.DEMO_WORKER_PASSWORD];
    if (passwords.some(value => !value || value.length < 16)) {
      throw new Error('Generate both demo passwords before initialization.');
    }
    const [ownerHash, workerHash] = await Promise.all(passwords.map(value => hash(value, 12)));
    await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(712615)`;
      if (await tx.organization.count()) return;
      const org = await tx.organization.create({data: {name:'Workforce OS Demo', language:'fr'}});
      const organizationId = org.id;
      const branch = await tx.branch.create({data: {organizationId, name:'Alger'}});
      const employee = await tx.employee.create({data: {
        organizationId, branchId:branch.id, employeeNumber:'DEMO-001',
        fullName:'Salarié Démo', startDate:new Date('2026-01-01'),
      }});
      for (const name of ['super_admin','company_admin','hr_manager','branch_manager','accountant','employee']) {
        await tx.role.create({data:{organizationId,name}});
      }
      for (const account of [
        {email:'payroll@example.test',fullName:'Employeur Démo',passwordHash:ownerHash,employeeId:null,role:'super_admin'},
        {email:'employee.demo@example.test',fullName:employee.fullName,passwordHash:workerHash,employeeId:employee.id,role:'employee'},
      ]) {
        const {role,...fields} = account;
        const user = await tx.user.create({data:{...fields,organizationId,branchId:branch.id}});
        const granted = await tx.role.findUniqueOrThrow({where:{organizationId_name:{organizationId,name:role}}});
        await tx.userRole.create({data:{organizationId,userId:user.id,roleId:granted.id}});
      }
    });
  }
} finally {
  await db.$disconnect();
}
