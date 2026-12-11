'use strict';

module.exports = {
  async up(query, Sequelize) {
    await query.sequelize.transaction(async transaction => {
      const options = { transaction };
      await query.createTable('AdminAuditEvents', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        actorId: { type: Sequelize.INTEGER, allowNull: false },
        actorUsername: { type: Sequelize.STRING(24), allowNull: false },
        targetId: { type: Sequelize.INTEGER, allowNull: false },
        targetUsername: { type: Sequelize.STRING(24), allowNull: false },
        action: { type: Sequelize.STRING(16), allowNull: false },
        roleFrom: Sequelize.STRING(16),
        roleTo: Sequelize.STRING(16),
        reason: Sequelize.STRING(200),
        createdAt: { type: Sequelize.DATE, allowNull: false }
      }, options);
      await query.addIndex('AdminAuditEvents', ['createdAt', 'id'], options);
      await query.addIndex('AdminAuditEvents', ['action', 'createdAt', 'id'], options);
    });
  },

  async down(query) {
    await query.dropTable('AdminAuditEvents');
  }
};
